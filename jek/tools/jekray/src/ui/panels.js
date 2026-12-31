import { reachRefused } from '../core/geometry.js';
import { benchName } from '../state/tabs.js';
import { clamp } from '../../../shared/core/limits.js';
import { makeAssemblyRow } from './assembly.js';
import { fmtDbm, fmtFs, fmtFs2, fmtFs3, fmtHz, fmtJ, fmtLen, fmtMw, fmtNum, fmtW, fmtWl } from '../core/format.js';
import { wavelengthColour } from '../core/colour.js';
import { absorbRange, glassKey, matLabel, refIndex } from '../core/glass.js';
import { ATOMS, ATOM_ISO, C_SI, KB } from '../core/cells.js';
import { TRAP_ATOMS, atomLines, particleOf, smallKa, trapFLabel } from '../core/traps.js';
import { MU_B } from '../core/zeeman.js';
import { cellDensity, cellPlan, cellProfile, cellResponse, evalPlan, nlcConvert } from '../core/nlc.js';
import { C_MM } from '../core/modulators.js';
import { RF_HORNS, RF_RX, RF_TX, applyRf, hornLam, normRf, normMount, mountedDia } from '../core/rf.js';
import { hornComps, hornPattern } from '../core/horns.js';
import { antennaHeld, antennaLater } from '../engines/antenna-field.js';
import { FIBRE_NG } from '../core/coherence.js';
import { PULSE_SAMPLES, applyPulse, fibreDisp, fibreGDD, fibreGamma, pulseDnu } from '../core/pulses.js';
import { deg } from '../core/maths.js';
import { nextName, normCoat, project, typeLabel } from '../state/project.js';
import { MIRROR_METALS, PROTECTED, chosenLayer, coatPreset, layerChoice, layerChoices, layerN, mirrorR, protectedCoat, qwot, stackAmp, withFilms } from '../../../shared/core/coatings.js';
import { MIRROR_SUB, mirrorCoatAmps } from '../core/mirror-coat.js';
import { cabs2 } from '../../../shared/core/numeric.js';
import { indexNotes } from '../../../shared/core/film.js';
import { filmSubCost } from '../../../shared/core/coatdesign.js';
import { METAL_NAMES } from '../../../shared/core/metals.js';
import { hooks } from '../core/hooks.js';
import { benchNms, getEl, lampEmits, lightMode, normElement } from '../state/elements.js';
import { lastTrace, rayPattern, sourcePol } from '../engines/trace.js';
import { netOnShow } from '../engines/steady.js';
import { linkBudget, rfSweep } from '../engines/rf-sweep.js';
import { getCss, inkA, removeFibre } from './render.js';
import { getPath, setParam } from '../state/params.js';
import { groupEls, ungroupEls } from './drawings.js';
import { groupMovePanel } from './mate3d.js';
import { snapVal } from './pointer.js';
import { CONNS, FIBRE_N, netPower, pkey, portName, portsOf } from '../engines/fibre.js';
import { signalSection } from './instruments.js';
import { refNm } from './optimise.js';
import {
  helpLine, beginEdit, bindSync, endEdit, fid, numInput, panel, param, propTable, renderPanel, selectBox,
  selectField, setFid, syncPanel, vs, wavelengthLimit
} from './panel.js';
import { h } from '../../../shared/ui/dom.js';
import {
  askForGlass, askForMaterial, axisFont, axisUnit, diffractionSection, drawAxes, drawCurveKey, glassNote, keyRows, materialOptions,
  nearestSaid, pickMaterial, plotArea, plotCsv, plotFrame, plotReading, plotSaveRow, plotZoom, removeSweeps, unknownGlass, unknownGlassNote,
  updateSyncButtons, zoomControls, zoomRange
} from './plots.js';
import { aberCache, aberSource, aberrations, diffractionLater } from '../engines/pd-cavity.js';
import { pulseReport } from '../engines/pulse.js';
import { lampRays, rayCount, screenStats, trapReport } from '../engines/screen-stats.js';
import { beamsSaid, particleTrapLater, scatterSection, trapProgress } from './scatter.js';
import { scatterPrep } from '../engines/scatter.js';
import { alignEls, changed, duplicateSel, lockedSays, moveToTab, removeEls, rotateEls, setLocked, zoomToSelection } from './actions.js';
import { addBench, checkpoint, selectEl } from './tabs.js';
import { exportScreen } from '../io/layout.js';
import { acctMark } from '../../../shared/ui/pro.js';
import { modReadoutSection } from '../io/mods.js';
import { fibreBendDb } from '../core/bend.js';
import { sayText, setProp } from './say.js';

function drawPulse(cv, el, view) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 160;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
  cv._csv = null;
  const R = pulseReport(el);
  g.fillStyle = getCss('--jek-ink-soft'); g.font = axisFont();
  if (!R) { g.fillText('no pulse reaches it', 4, 14); return; }
  let xs, ys, sx, sy, xr, yr;
  if (view === 'time') {
    const span = R.t[R.t.length - 1] - R.t[0], u = span > 3e5 ? [1e-3, 'ns'] : span > 3000 ? [1e-3, 'ps'] : [1, 'fs'];
    if (u[1] === 'ns') u[0] = 1e-6;
    xs = R.t.map(t => (t - R.tMin) * u[0]); ys = R.I;
    sx = { kind: 'plain', title: 'time from the first pulse, ' + u[1] }; sy = { kind: 'plain', title: 'power, W' };
    plotCsv(cv, el.name + ' pulse in time', ['time_fs', 'power_W'], () => R.t.map((t, i) => [t - R.tMin, R.I[i]]));
  } else if (view === 'spectrum') {
    const pk = Math.max(...R.S) || 1;
    xs = R.nm; ys = R.S.map(v => v / pk);
    sx = { kind: 'plain', title: 'nm' }; sy = { kind: 'plain', title: 'spectrum, of its peak' };
    plotCsv(cv, el.name + ' spectrum', ['wavelength_nm', 'relative_intensity'], () => R.nm.map((n, i) => [n, ys[i]]));
  } else {
    xs = R.nm; ys = R.spectralPhase;
    sx = { kind: 'plain', title: 'nm' }; sy = { kind: 'plain', title: 'spectral phase less delay, rad' };
    plotCsv(cv, el.name + ' spectral phase', ['wavelength_nm', 'phase_rad'], () => R.nm.map((n, i) => [n, ys[i]]));
  }
  const ok = ys.map((v, i) => isFinite(v) && isFinite(xs[i]));
  const X = xs.filter((v, i) => ok[i]), Y = ys.filter((v, i) => ok[i]);
  if (X.length < 2) { g.fillText('nothing to show', 4, 14); return; }
  xr = [Math.min(...X), Math.max(...X)]; yr = [Math.min(0, ...Y), Math.max(...Y)];
  if (!(yr[1] > yr[0])) yr[1] = yr[0] + 1;
  if (view !== 'time') { const p = 0.05 * (yr[1] - yr[0]); yr = [yr[0] - (view === 'phase' ? p : 0), yr[1] + p]; }
  const A = plotArea(g, w, hgt, yr, sy);
  g.save(); g.beginPath(); g.rect(A.l, A.t - 2, A.w + 2, A.h + 4); g.clip();
  g.strokeStyle = getCss('--jek-cyan'); g.lineWidth = 1.5; g.beginPath();
  let pen = false;
  xs.forEach((x, i) => {
    if (!ok[i]) { pen = false; return; }
    const px = A.l + (x - xr[0]) / (xr[1] - xr[0] || 1) * A.w, py = A.t + A.h - (ys[i] - yr[0]) / (yr[1] - yr[0]) * A.h;
    pen ? g.lineTo(px, py) : g.moveTo(px, py); pen = true;
  });
  g.stroke(); g.restore();
  drawAxes(g, A, xr, yr, sx, sy);
}
/* the pulse section of a screen's, photodiode's or fibre tip's panel */
/* with nothing pulsed on the bench, the section is there but greyed, as the screens' Pulse tab is */
/* with nothing pulsed on the bench: no section at all (it would only say there is nothing to show) */
export function pulseSectionEmpty() {}
export function pulseSection(el) {
  const vsEl = vs(el);
  vsEl.pulseView = vsEl.pulseView || 'time';
  if (el.type !== 'screen') panel.append(h('h3', null, 'Pulse'));
  const tabs = h('div', { class: 'rt-tabs' });
  const cv = h('canvas', { height: '160', style: 'width:100%;display:block' });
  const draw = () => drawPulse(cv, el, vsEl.pulseView);
  for (const [k, label] of [['time', 'Time'], ['spectrum', 'Spectrum'], ['phase', 'Phase']]) {
    const b = h('button', { class: 'rt-tab' + (vsEl.pulseView === k ? ' on' : ''), type: 'button', onclick: () => { vsEl.pulseView = k; [...tabs.children].forEach(x => x.classList.toggle('on', x === b)); draw(); } }, label);
    tabs.append(b);
  }
  panel.append(tabs, h('div', { style: 'margin-top:0.3rem' }, cv), plotSaveRow(cv));
  const box = h('div', { class: 'rt-readout' });
  panel.append(box);
  let sig = '';
  bindSync(cv, () => {
    const R = pulseReport(el);
    const rows = [];
    if (!R) rows.push(['', 'No pulsed source reaches it. Give a source (or a fibre laser) a pulse duration.']);
    else {
      // a figure a row: the duration and how it stands against its limit, the peak and a pulse's energy, then each pulse's
      // delay and dispersion
      const many = R.branches.length > 1;
      rows.push(['Duration (FWHM)', R.dur ? fmtFs(R.dur) : 'more than one pulse: see below']);
      if (R.dur && R.tl) rows.push(['Transform limit', fmtFs(R.tl) + ' (' + (+(R.dur / R.tl).toPrecision(3)) + '\u00d7 it)']);
      rows.push(['Peak power', fmtW(R.peak)]);
      if (R.parts.length === 1) rows.push(['Energy a pulse', fmtJ(R.parts[0].energy)]);
      for (const b of R.branches) {
        const who = many ? 'Pulse ' + b.n + ' ' : '';
        rows.push(many ? ['Pulse ' + b.n + ' (' + (+(100 * b.share).toPrecision(3)) + '%' + (b.half ? ', the ' + b.half + ' half' : '') + ')', fmtFs(b.arrive) + ' after the first'] : ['Delay', fmtFs(b.GD)]);
        rows.push([who + 'GDD', fmtFs2(b.GDD)], [who + 'TOD', fmtFs3(b.TOD)]);
        if (!b.shown) rows.push(['', (many ? 'Pulse ' + b.n : 'It') + ' is not in the plot: too far off.']);
        const sig3 = (v, eps) => Math.abs(v) < eps ? '0' : String(+v.toPrecision(3));
        if (Math.abs(b.chirpY) > 1e-4 || b.pft > 0.01) rows.push(['', 'spatial chirp ' + sig3(1000 * b.chirpY, 0.05) + ' µm/nm, angular dispersion ' + sig3(1e6 * b.angD, 0.005) + ' µrad/nm, pulse-front tilt ' + sig3(b.pft, 0.005) + '°']);
      }
    }
    const s2 = JSON.stringify(rows);
    if (s2 !== sig) { sig = s2; box.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]))); }
    draw();
  });
  panel.append(helpLine('From the spectral phase across each pulsed laser’s spectrum.', ['Worked out from reference rays traced at ' + PULSE_SAMPLES + ' wavelengths across each pulsed laser’s spectrum: their optical paths through glass, prisms, gratings, chirped mirrors and fibre are the spectral phase, taken at the centre of the arriving beam with each wavelength’s own wavefront tilt, so prism and grating compressors come out without formulas. Pulses by different paths of one laser add as fields (a delay line shows spectral fringes); separate lasers and the two polarisations add as powers. Group delay dispersion (GDD) and third-order dispersion (TOD) are from a fit to the phase; the plot uses the full fit. A pulse whose spectrum a fibre\u2019s nonlinearity reshaped (self-phase modulation) carries that spectrum and its phase on top.'], 'note', 'margin-top:0.4rem'));
}
/* what the Trap tab says of a sphere too large for the pull it is given, a small particle's (core/traps.js smallKa); '' for one that is not */
export const trapRough = (mat, T) => (T.ka <= smallKa(mat, T.np / T.nMed) ? '' : 'The pull of the light is worked out as for a small particle, and this one is large for that: its radius is ' + (+T.ka.toPrecision(2)) + ' of a wavelength/2\u03c0 (ka), past ' + (+smallKa(mat, T.np / T.nMed).toPrecision(2)) + '. So ' +
  (T.trap ? 'where it is held, the depth and the frequencies are' : 'whether it is held is') + ' rough. The scattered power and the radiation pressure are for its size (Mie theory).');
/* The screen's Trap tab: an optical trap for a chosen atom or dielectric sphere where the light here is brightest */
function trapSection(el) {
  const isPart = el.type === 'particle';           // a Particle part: the trap for it where it is, from its scattering run
  panel.append(h('h3', null, 'Optical trap'));
  const rows0 = h('div', { class: 'rt-rows' });
  if (!isPart) rows0.append(selectField('Trap for', [['none', 'Nothing'], ...Object.entries(TRAP_ATOMS).map(([k, a]) => [k, a.name + ' atoms'])],
    () => el.trap, v => { el.trap = v; }, { wide: true }), helpLine('A particle is a part of its own: add a Particle where the light is.'));
  if (el.trap in TRAP_ATOMS) rows0.append(selectField('Ground state', [['avg', 'Hyperfine levels averaged'], ['lo', trapFLabel(el.trap, 'lo')], ['hi', trapFLabel(el.trap, 'hi')]],
    () => el.trapF, v => { el.trapF = v; }, { wide: true }));
  panel.append(rows0);
  if (el.trap === 'none') {
    panel.append(helpLine('Choose atoms to read the trap the light makes here.', ['Choose atoms to read the optical trap the light here makes: where they sit, how deep the trap is, its trap frequencies each way and how much light it scatters. Put the screen at (or near) the focus and untick “Stop the rays it records” on the Screen tab so the light carries on. Every beam through the screen’s region counts, whichever way it goes: beams from one laser add as fields, so two counter-propagating beams make a standing wave.'], 'note', 'margin-top:0.5rem'));
    return;
  }
  const box = h('div', { class: 'rt-readout' });
  const run = isPart ? trapProgress() : null;
  panel.append(box);
  if (run) panel.append(run.box);
  let sig = '';
  const fq = f => f === null || f === undefined ? 'none (not trapped this way)' : f >= 1e3 ? (+(f / 1e3).toPrecision(4)) + ' kHz' : (+f.toPrecision(4)) + ' Hz';
  const tK = K => Math.abs(K) >= 1 ? (+K.toPrecision(4)) + ' K' : Math.abs(K) >= 1e-3 ? (+(K * 1e3).toPrecision(4)) + ' mK' : Math.abs(K) >= 1e-6 ? (+(K * 1e6).toPrecision(4)) + ' µK' : (+(K * 1e9).toPrecision(4)) + ' nK';
  const off = (v, what) => fmtLen(Math.abs(v)) + ' ' + what;
  bindSync(box, () => {
    const PT = isPart ? particleTrapLater(el) : null, { D, busy } = isPart ? { D: null, busy: PT.busy } : diffractionLater(el), rows = [];
    const T = isPart ? PT.T : D && D.trap ? trapReport(el, D.trap) : null;
    if (run) run.show(!T && !PT.none && busy);
    if (!T) rows.push(['', isPart ? (PT.none ? 'No Gaussian beam passes the particle.' : PT.says || 'Working out the trap…') : D && D.trapLeft && !D.trapAsked ? 'The trap is worked out when the sweep is paused: this tab was not open when the sweep began.' : busy || (D && !D.trap) ? 'Working out the trap…' : 'No Gaussian beam reaches this screen.']);
    else if (T.error) rows.push(['', 'No trap: ' + (T.error === 'no focused beam' ? 'no beam through here has a field to take.' : T.error)]);
    else {
      const sph = el.trap === 'sphere';
      rows.push(['Light', beamsSaid(T) + ', ' + (T.I >= 1e7 ? (+(T.I / 1e7).toPrecision(4)) + ' kW/cm²' : (+(T.I / 1e4).toPrecision(4)) + ' W/cm²') + (T.trap ? ' where the trap holds it' : isPart ? ' at the particle' : ' at the screen, on the beam’s axis')]);
      if (sph && el.trapShape !== 'sphere') rows.push(['', 'The particle is ' + ({ cylinder: 'a rod', capsule: 'a rod', spheroid: 'a spheroid' })[el.trapShape] + ' (the Scattering tab has its shape): the trap is read for the sphere of the same volume, ' + fmtLen(particleOf(el).rEq * 1e-6) + ' in radius.']);
      if (sph) rows.push(['Particle', (METAL_NAMES[el.trapMat] || el.trapMat) + ', n = ' + (+T.np.toPrecision(5)) + (T.kap > 0 ? ' + ' + (+T.kap.toPrecision(4)) + 'i' : '') + ', radius ' + fmtLen(particleOf(el).rEq * 1e-6) + ' in a medium of n = ' + (+T.nMed.toPrecision(5)) + (el.trapMed === 'bench' ? ' (the bench’s, where the light is)' : '') + ', mass ' + (+(T.mass * 1e3).toPrecision(3)) + ' g']);
      const rough = sph ? trapRough(el.trapMat, T) : '';
      if (rough) rows.push(['Pull', rough]);
      if (!T.trap && T.depthK < 0) rows.push(['', 'The particle is repelled by the light (' + (sph ? 'its index is below the medium’s' : 'blue of the D lines') + '): a barrier ' + tK(-T.depthK) + ' high at the brightest point, not a trap.']);
      else if (!T.trap && T.away) rows.push(['', 'No trap near ' + (isPart ? 'the part' : 'the screen') + ': the light pulls the particle away along the beam (' + off(T.dz, T.dz >= 0 ? (isPart ? 'past the part' : 'past the screen') : 'before it') + '), as a collimated beam on its own does. A focus, or a second beam against it for a standing wave, would hold it here.']);
      else if (!T.trap) rows.push(['', 'No stable trap: ' + (sph ? 'radiation pressure outweighs the pull of the focus along the beam (a higher numerical aperture, a smaller particle, or a second beam against it would hold it)' : 'the force does not settle to zero here') + '.']);
      else {
        rows.push(['Where', 'along the beam ' + off(T.dz, T.dz >= 0 ? (isPart ? 'past the part' : 'past the screen') : 'before it') + (Math.abs(T.dx) > 1e-7 || Math.abs(T.dy) > 1e-7 ? '; across ' + fmtLen(T.dx) + (T.tilted ? ' (level), ' + fmtLen(T.dy) + ' up from the beam (square to it)' : ' in the plane, ' + fmtLen(T.dy) + ' out of it') : '') + (isPart && el.scatAt !== 'trap' && T.apart > 1e-6 ? '. The particle is ' + fmtLen(T.apart) + ' from there' : '')]);
        rows.push(['Depth', tK(T.depthK) + (sph ? ' (' + (+T.kT.toPrecision(4)) + ' kT at ' + el.trapT + ' K)' : ' (' + fmtHz(T.depthHz) + ')')]);
        // (a beam that rises: its own axes, across it level and up from it square to it)
        rows.push(['Frequencies', 'across ' + fq(T.fx) + (T.tilted ? ' level, ' + fq(T.fy) + ' up from the beam' : ' in the plane, ' + fq(T.fy) + ' out of it') + '; along the beam ' + fq(T.fz)]);
        // (N/m, as pN per µm: what a trap's calibration is quoted in)
        const kq = v => (+(v * 1e6).toPrecision(4)) + ' pN/\u00b5m';
        if (sph && T.k) rows.push(['Stiffness', 'across ' + kq(T.k[0]) + (T.tilted ? ' level, ' + kq(T.k[1]) + ' up from the beam' : ' in the plane, ' + kq(T.k[1]) + ' out of it') + '; along the beam ' + kq(T.k[2])]);
      }
      const pw = v => v >= 1e-3 ? (+(v * 1e3).toPrecision(3)) + ' mW' : v >= 1e-6 ? (+(v * 1e6).toPrecision(3)) + ' \u00b5W' : v >= 1e-9 ? (+(v * 1e9).toPrecision(3)) + ' nW' : (+(v * 1e12).toPrecision(3)) + ' pW';
      if (sph && T.trap) {
        const q = v => v === null ? '\u2013' : v >= 1e4 ? v.toExponential(2).replace('e+', ' \u00d7 10^') : (+v.toPrecision(3)).toString();
        if (T.G > 0) rows.push(['Damping', '\u0393/2\u03c0 = ' + fmtHz(T.G / (2 * Math.PI)) + ' by ' + (T.dampBy === 'air' ? 'the air (mean free path ' + fmtLen(T.mfp * 1e3) + ', Knudsen number ' + (+T.Kn.toPrecision(3)) + ')' : 'the water\u2019s viscosity') +
          '; Q ' + q(T.Q[0]) + ', ' + q(T.Q[1]) + ', ' + q(T.Q[2]) + ' (x, y, z)' + (T.Q.some(v => v !== null && v < 0.5) ? ': overdamped where Q is under \u00bd' : '')]);
        // gas damping is still beta: Gieseler et al.'s own measurements differ from the formula it uses
        if (T.G > 0 && T.dampBy === 'air') rows.push(['Gas damping (beta)', 'Gieseler et al.\u2019s formula for a sphere of the nominal size and density. Their own measurements differ from it by 25 to 55% (see the validation page), so read the damping and Q as estimates.']);
        if (!(T.G > 0)) rows.push(['Damping', T.dampBy === 'vacuum' ? 'none from a gas (vacuum): only photon recoil and the laser\u2019s noise, not modelled' : 'none from a gas here: set the medium to Air for a pressure']);
      }
      if (sph) rows.push(['Scattering', pw(T.Psc) + ' scattered; radiation pressure ' + (+(T.Fscat * 1e15).toPrecision(3)) + ' fN from one beam of this intensity']);
      else {
        rows.push(['Scattering', (+T.sc.toPrecision(3)) + ' photons/s']);
        rows.push(['Recoil heating', tK(T.heat) + '/s' + (T.trap && T.heat > 0 ? ', the depth in ' + (+(T.depthK / T.heat).toPrecision(3)) + ' s' : '')]);
        if (T.near) rows.push(['', 'Within 1 THz of a D line: hyperfine structure and saturation, left out here, matter.']);
      }
      if (sph && el.trapMed !== 'bench' && Math.abs(T.nMed - T.nBench) > 1e-3) rows.push(['', 'The medium set here (n = ' + (+T.nMed.toPrecision(4)) + ') is not the bench’s where the light is (n = ' + (+T.nBench.toPrecision(4)) + '): the focus is the bench’s. For a liquid, put the trap in a block of it on the bench (Water is in the catalogue) so the focus is right too.']);
      if (T.skipped) rows.push(['', T.skipped + ' beam' + (T.skipped > 1 ? 's' : '') + ' through here left out: no field could be taken for ' + (T.skipped > 1 ? 'them.' : 'it.')]);
    }
    const s2 = JSON.stringify(rows);
    if (s2 !== sig) { sig = s2; box.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]))); }
  });
  panel.append(helpLine('The force on the particle from each beam’s full field near the focus.', [(isPart ? 'The trap is looked for from where the strongest beam passes the part, and its place is given from there. ' : '') + 'Every beam through the screen’s region is taken as its full vector field near the focus (the Rayleigh–Sommerfeld integral from its pupil, so a steep focus and polarisation count); one not converging to a focus ahead (collimated, or past its focus) is taken as its propagated field instead. Beams of one laser added as fields. The particle is a dipole: the force on it is Re(α Σ Eⱼ ∇Eⱼ*)/2, its real part the pull towards bright light, its imaginary part radiation pressure. Beams may come in from any direction in the bench plane (crossed standing waves make a 2D lattice); their relative phases follow their path lengths, which in the lab drift unless locked. Nothing can come in from above or below the bench. Newton’s method finds where the force is zero, starting from the brightest point, and the stiffness there gives the trap frequencies (x across the arriving beam in the bench plane, y out of it, z along it). ' +
    (el.trap === 'sphere' ? 'A sphere’s pull is that of a small dipole, Clausius–Mossotti in its medium: good for radii well below the wavelength (Rayleigh particles). Its scattered power and the radiation pressure that pushes it are Mie theory’s, for a sphere of its size.' : 'An atom’s is from its D lines, counter-rotating terms and core included, for linear polarisation; hyperfine structure and the vector shift of circular light are left out; heating is photon recoil only.')], 'note', 'margin-top:0.4rem'));
}
const pulsedFibreLaser = () => project.elements.find(e => e.type === 'fcomp' && e.kind === 'laser' && e.tau > 0);
/* the checkbox that makes a laser pulsed (mode-locked) or continuous. Turning it on restores
   the last duration (100 fs to start with); turning it off gives back the line it had */
export function pulseToggle(el) {
  const cb = h('input', { type: 'checkbox' });
  cb.checked = el.tau > 0;
  cb.addEventListener('change', () => {
    checkpoint();
    const V = vs(el);
    if (cb.checked) {
      V.cw = { coh: el.coh, lineshape: el.lineshape };
      el.tau = V.lastTau > 0 ? V.lastTau : 100;
      applyPulse(el);
    } else {
      V.lastTau = el.tau; el.tau = 0;
      if (V.cw) { el.coh = V.cw.coh; el.lineshape = V.cw.lineshape; }
    }
    changed(true);
  });
  return h('label', { class: 'rt-check' }, cb, 'Pulsed: a mode-locked laser');
}
/* is any laser pulsed? then screens, photodiodes and fibre tips offer the pulse */
export const anyPulse = () => project.elements.some(e => (e.type === 'source' || (e.type === 'fcomp' && e.kind === 'laser')) && e.tau > 0);
/* the pulse a source launches, at the laser: bandwidth, coherence, energy and peak power */
export function pulseLine(el) {
  const P = el.tau > 0 ? el : null;
  if (!P) return 'A duration of 0 is a continuous laser. Give a mode-locked laser its pulse duration (the FWHM at its transform limit) and the tool traces ' + PULSE_SAMPLES + ' wavelengths across its spectrum to work out what the optics do to the pulse: see the Pulse tab of a screen, or a photodiode.';
  const dnu = pulseDnu(P), dl = P.wavelength * P.wavelength * 1e-9 * dnu / 299792458;
  const E = (P.power || 0) * 1e-3 / (P.rep * 1e6), pk = (P.pshape === 'gauss' ? 0.9394 : 0.8814) * E / (P.tau * 1e-15);
  const x = 4 * Math.LN2 * (P.gdd0 || 0) / (P.tau * P.tau);
  return 'Bandwidth ' + (+dl.toPrecision(3)) + ' nm (' + fmtHz(dnu) + ', FWHM), so a coherence length of ' + fmtLen(C_MM / dnu) + ': that sets the line, Gaussian, and fringes between paths wash out as a white-light interferometer\u2019s do. ' +
    'Pulse energy ' + fmtJ(E) + ' at ' + fmtW(E * P.rep * 1e6) + ' average; peak power ' + fmtW(pk) + ' at the transform limit.' +
    (P.gdd0 ? ' With that chirp it leaves ' + fmtFs(P.tau * Math.sqrt(1 + x * x)) + ' long.' : '');
}
/* why each of a part's readout tabs has nothing to show here ('': it has), for the tab's tooltip and for the tab opened */
function tabWhy(el) {
  const what = el.type === 'screen' ? 'this screen' : 'this ' + typeLabel(el).toLowerCase();
  const all = (lastTrace.screens && lastTrace.screens[el.id]) || [];
  const mode = lightMode(), inField = 'read in the diffracted field: Settings \u203a Diffracted field';
  return {
    rays: all.some(t => !t.chief) ? '' : mode !== 'rays' ? 'Rays are traced in the Rays model: Settings \u203a Rays' : 'No rays of a fan reach ' + what,
    aber: all.some(t => !t.chief) ? '' : mode !== 'rays' ? 'Aberrations are worked out from rays: Settings \u203a Rays' : 'No rays of a fan reach ' + what + ' to sweep across the field',
    plots: mode !== 'field' ? 'Its diffraction maps and plots are ' + inField : all.length ? '' : 'Nothing reaches ' + what,
    pulse: ((lastTrace.pulses && lastTrace.pulses[el.id]) || []).length ? '' : 'No pulse reaches ' + what + ' (a source or fibre laser with \u201cPulsed\u201d ticked)',
    trap: mode !== 'field' ? 'A trap is ' + inField : (el.type === 'particle' ? scatterPrep(el) : all.some(t => t.chief)) ? '' : 'No Gaussian beam reaches ' + what,
    scatter: mode !== 'field' ? 'A particle\u2019s light is ' + inField : scatterPrep(el) ? '' : 'No Gaussian beam reaches ' + what,
  };
}
/* The tabs of an element that reads the light arriving at it (a screen, a mirror's face):
   its own settings first, then the readouts. Draws the open readout and returns true, or
   false to leave the settings to the caller. */
export function readTab(el, was) {
  if (el.type === 'ccd') return 'frame';
  if (el.type === 'spectrometer') return 'spectrum';
  if (!['screen', 'mirror', 'particle'].includes(el.type)) return was || 'figs';
  const why = tabWhy(el);
  if (was && !why[was]) return was;
  return el.type === 'particle' ? (why.trap && !why.scatter ? 'scatter' : 'trap') : why.plots ? 'figs' : 'plots';
}
/* the first rows of a part's Readout, above its tabs: what is read, and how much of it (the rest is on the tab Figures) */
function readoutMain() { return h('div', { class: 'rt-readout rt-mainfigs', 'data-readout': 'main' }); }
export function readoutTabs(el, stabs) {
  if (vs(el).screenTab === 'params') return false;
  const figs = stabs[0][0] === 'figs';
  if (figs) panel.append(readoutMain());
  const tabs = h('div', { class: 'rt-tabs' });
  // every tab is always there; one with nothing to show here is greyed, and says why
  if (!stabs.some(([k]) => k === vs(el).screenTab)) vs(el).screenTab = stabs[0][0];
  // (one that had something to show gives way to the first when the light model is changed to one that has nothing for it;
  // opened by hand with nothing in it, it stays and says why. S: the tab last seen open, the model it was seen in, whether it had
  // something there, and the trace that said so: until the bench is traced in the new model, what it says is the old one's)
  const S = vs(el), base = stabs[0][0], gone = () => {
    const m = lightMode(), has = !tabWhy(el)[S.screenTab];
    if (S.tabSeen === S.screenTab && S.tabLight !== m) { if (S.tabHad && !has) return true; if (S.tabTrace === lastTrace) return false; }
    Object.assign(S, { tabSeen: S.screenTab, tabLight: m, tabHad: has, tabTrace: lastTrace });
    return false;
  };
  // (tabLeft: the tab given way so, opened again once it has something to show, unless another is chosen by hand meanwhile)
  const back = () => S.tabLeft && !tabWhy(el)[S.tabLeft];
  if (S.screenTab !== base && gone()) { S.tabLeft = S.screenTab; S.screenTab = base; gone(); }
  else if (S.screenTab !== base) S.tabLeft = null;
  else if (back()) { S.screenTab = S.tabLeft; S.tabLeft = null; gone(); }
  const btns = {};
  for (const [key, label] of stabs) {
    btns[key] = h('button', { class: 'rt-tab' + (vs(el).screenTab === key ? ' on' : ''), type: 'button', 'data-keep': '',
      onclick: () => { vs(el).screenTab = key; vs(el).tabLeft = null; renderPanel(); } }, label);
    tabs.append(btns[key]);
  }
  bindSync(tabs, () => {
    const why = tabWhy(el);
    for (const [k, w] of Object.entries(why)) if (btns[k]) { btns[k].classList.toggle('empty', !!w); btns[k].title = w; }
    if (S.screenTab !== base && S.screenTab !== 'params' && gone() || S.screenTab === base && back()) setTimeout(renderPanel);
  });
  panel.append(tabs);
  const tab = vs(el).screenTab;
  if (tab === 'figs') { panel.append(readoutBox('screen'), el.type === 'mirror' && el.mmw && el.R ? readoutBox('mirror') : '', h('div', { class: 'rt-actions' }, acctMark(dataBtn(el, 'rt-btn'), 'export a ' + el.type + '\u2019s data'))); return true; }
  if (tab === 'plots') { screenPlots(el); return true; }
  if (tab === 'rays') { rayPlots(el); return true; }
  if (tab === 'aber') { aberSection(el); return true; }
  if (tab === 'pulse') { pulseSection(el); return true; }
  if (tab === 'trap') { trapSection(el); return true; }
  if (tab === 'scatter') { scatterSection(el); return true; }
  if (tab === 'mods') { modReadoutSection(el); return true; }                   // the mods' readouts
  return false;
}
export function screenParams(el) {

  panel.append(h('h3', null, 'Screen'));
  const stop = h('input', { type: 'checkbox' });
  stop.checked = el.absorb;
  stop.addEventListener('change', () => { checkpoint(); el.absorb = stop.checked; changed(false); });
  // flat or curved: a curved screen takes a radius, and remembers it while flat
  const srows = h('div', { class: 'rt-rows' },
    selectField('Shape', [['flat', 'Flat'], ['curved', 'Curved']], () => el.R ? 'curved' : 'flat', v => {
      if (v === 'curved') el.R = vs(el).lastR || -100;
      else { if (el.R) vs(el).lastR = el.R; el.R = null; }
    }));
  if (el.R) srows.append(param('Radius (mm)', el, 'R', { wide: true }));
  srows.append(param('Width (mm)', el, 'length'));
  srows.append(h('label', { class: 'rt-check wide' }, stop, 'Stop the rays it records'));
  // its diffraction pattern on its face, in the 3D view
  {
    const fm = h('input', { type: 'checkbox' });
    fm.checked = !!el.faceMap;
    fm.addEventListener('change', () => { checkpoint(); if (fm.checked) el.faceMap = true; else delete el.faceMap; changed(false); });
    if (!el.phosphor) srows.append(h('label', { class: 'rt-check wide', title: 'Paints the irradiance map from its Diffraction tab onto the screen\u2019s face in the 3D view, where the light lands on it, in the same colours and scale.' }, fm, 'Show its diffraction pattern on its face (3D view)'));
  }
  panel.append(srows);
  // a phosphor screen: how long its glow lasts, and its colour
  if (el.phosphor) {
    panel.append(h('h3', null, 'Phosphor'));
    const cid = 'rtf' + setFid(fid + 1), ci = h('input', { type: 'color', id: cid, value: el.glow });
    ci.addEventListener('change', () => { checkpoint(); el.glow = ci.value; changed(false); });
    bindSync(ci, () => { ci.value = el.glow; });
    panel.append(h('div', { class: 'rt-rows' }, param('Decay time (s)', el, 'decay'), h('div', { class: 'rt-f' }, h('label', { for: cid }, 'Glow colour'), ci)));
    panel.append(h('p', null, 'Its face glows where the light lands and fades after the light moves on, to 1/e in the decay time, leaving a trail: from the rays, or from the diffracted field when the bench shows it. In 3D the glow is on its face.'));
  }
  panel.append(h('p', { style: 'margin-top:0.6rem' }, 'The screen records rays arriving on its ticked face, and with the box ticked stops them there; its back stops light too, and records none. Untick the box to sample a beam without blocking it, which is how to measure a cavity: light then passes from either side. Its length is how far it reaches across the bench, which sets what it catches and the span of its plots.' +
    (el.R ? ' The radius curves it: negative puts the centre of curvature on the side the light comes from (a retina, or a surface curved round a focus so every point is the same distance from it), positive bulges towards the light (a curved image field).' : ' Make it curved for a retina, a curved image field or a surface the same distance from a focus all round.')));
}

const RAY_PLOTS = [
  ['spot', 'Spot diagram: across and up'],
  ['power', 'Power of each ray against position'],
  ['phase', 'Phase against position'],
  ['wave', 'Wavefront error against position'],
  ['fan', 'Ray fan: position against pupil'],
  ['angle', 'Arrival angle against position'],
  ['opl', 'Optical path against position'],
];
/* a plot's file is named as the plot is in its list ("Spot diagram: across and up" is "Screen spot diagram") */
const plotName = (el, list, view) => el.name + ' ' + (list.find(([v]) => v === view) || ['', view])[1].split(':')[0].replace(/^[A-Z](?=[a-z])/, a => a.toLowerCase());
function rayPlots(el) {
  if (!RAY_PLOTS.some(([v]) => v === vs(el).rayView)) vs(el).rayView = 'power';
  const sel = h('select', { id: 'rtf' + (setFid(fid + 1)) });
  for (const [v, t] of RAY_PLOTS) sel.append(h('option', { value: v }, t));
  sel.value = vs(el).rayView;
  sel.addEventListener('change', () => { vs(el).rayView = sel.value; renderPanel(); });
  const rows = propTable(el, [{ name: 'Plot', cell: sel }]);
  panel.append(rows);

  const cv = h('canvas', { height: '170', style: 'width:100%;display:block' });
  const note = h('p', { class: 'note', style: 'margin-top:0.4rem' });
  const getZ = () => plotZoom(el, 'ray-' + vs(el).rayView), redraw = () => drawRayPlot(cv, note, el);
  panel.append(h('div', { style: 'margin-top:0.35rem' }, plotFrame(cv, () => 'ray-' + vs(el).rayView, getZ, redraw)), plotReading(cv),
    zoomControls(cv, getZ, redraw, () => vs(el).rayView === 'power', dataBtn(el)), note, note._more = h('p', { class: 'note' }));
  bindSync(cv, () => drawRayPlot(cv, note, el));
}

const ABER_PLOTS = [
  ['spots', 'Spot diagram across the field'],
  ['fan', 'Ray fans across the field'],
  ['wave', 'Wavefront error against pupil'],
  ['curv', 'Field curvature: best focus against field'],
  ['dist', 'Distortion against field'],
  ['rms', 'RMS wavefront error against field'],
];
function aberSection(el) {
  const { list, src } = aberSource(el);
  if (!ABER_PLOTS.some(([v]) => v === vs(el).aberView)) vs(el).aberView = 'spots';
  const point = src && Math.abs(src.divergence) > 1e-9;
  const rows = h('div', { class: 'rt-rows' },
    selectField('Source', list.map(e => [e.id, e.name]), () => (src ? src.id : ''), v => { el.abSrc = v; }, { wide: true }),
    point ? param('Object height (±mm)', el, 'abH') : param('Field angle (±°)', el, 'abAng'),
    param('Fields', el, 'abN'),
    param('Rays per field', el, 'abRays'));
  panel.append(rows);
  const sel = h('select', { id: 'rtf' + (setFid(fid + 1)) });
  for (const [v, t] of ABER_PLOTS) sel.append(h('option', { value: v }, t));
  sel.value = vs(el).aberView;
  sel.addEventListener('change', () => { vs(el).aberView = sel.value; renderPanel(); });
  panel.append(propTable(el, [{ name: 'Plot', cell: sel }]));
  const cv = h('canvas', { height: '200', style: 'width:100%;display:block' });
  const note = h('p', { class: 'note', style: 'margin-top:0.4rem' });
  const box = h('div', { class: 'rt-readout' });
  const getZ = () => plotZoom(el, 'aber-' + vs(el).aberView), redraw = () => drawAberPlot(cv, note, el);
  panel.append(h('div', { style: 'margin-top:0.35rem' }, plotFrame(cv, () => 'aber-' + vs(el).aberView, getZ, redraw)), plotReading(cv),
    zoomControls(cv, getZ, redraw), note, box);
  let sig = '';
  bindSync(cv, () => {
    drawAberPlot(cv, note, el);
    const A = aberrations(el), s2 = A ? aberCache.key : 'none';
    if (s2 === sig) return;
    sig = s2;
    box.replaceChildren(...aberReadout(el, A));
  });
  panel.append(helpLine('How the fields, distortion and wavefront here are worked out.', ['The source is traced again at each field, ' +
    (point ? 'moved across by an object height and aimed back' : 'turned by a field angle') + ' about where its axis first meets an element that bends or cuts the light; with a stop further along, each field\u2019s chief ray is aimed through its centre, so the aperture stop stays filled wherever it is. ' +
    'On this screen, for each field: the chief ray (the fan’s middle) against its paraxial height gives the distortion; the spread about it the spot; the best focus along the normal the tangential field curve. ' +
    'The wavefront is each ray’s optical path carried back to a sphere about where the chief ray lands, through the last element it met (the exit pupil, near enough), in waves: positive where the wave leads, so a positive W040 is under-corrected. The pupil coordinate runs the same way as the image height, as in Welford\u2019s and lens design codes\u2019 convention, so the signs of coma and distortion are the usual ones. ' +
    'Zernike terms are fitted along the meridian (fringe numbering, the tangential ones), and Seidel’s across the fields; H is the field over its largest. The bench is 2D, so this is the tangential section only: astigmatism and field curvature show together as W22T, a focus that moves with the field. One wavelength (the first) down the path most rays take.'], 'note', 'margin-top:0.4rem'));
}
/* where the light is sharpest, on the axis and at the field's two edges: said once where both edges are alike, as a system
   square to its screen has them, and each by itself where they are not */
export function bestFocusSaid(ok, f0, fld) {
  const far = d => fmtLen(Math.abs(d)) + (d >= 0 ? ' nearer the optics' : ' further on'), axis = fmtLen(Math.abs(f0.dz)) + (f0.dz >= 0 ? ' before' : ' past') + ' the screen on axis';
  const lo = ok.reduce((b, f) => f.H < b.H ? f : b), hi = ok.reduce((b, f) => f.H > b.H ? f : b), alike = Math.abs(lo.curv - hi.curv) <= 0.02 * Math.max(Math.abs(lo.curv), Math.abs(hi.curv));
  const ends = [lo, hi].filter(f => f !== f0);
  if (!ends.length) return axis;
  if (ends.length === 2 && alike) return axis + '; at the edges of the field ' + far(hi.curv) + ' than that';
  return axis + ends.map(f => '; at ' + fld(f.f) + ' ' + far(f.curv) + ' than that').join('');
}
function aberReadout(el, A) {
  if (!A) return [];                                    // (the words in the plot's place say why)
  const ok = A.fields.filter(f => f.ok);
  if (!ok.length) return [h('p', { class: 'note' }, 'Too few rays of ' + A.srcName + ' reach this screen at any field (five or more are needed).')];
  const w = v => isFinite(v) ? (Math.abs(v) < 5e-6 ? '0' : Math.abs(v) >= 100 ? v.toFixed(0) : (+v.toPrecision(3)).toString()) + ' λ' : '–';
  const fld = f => A.point ? fmtLen(Math.abs(f)).replace(/^/, f < 0 ? '−' : '') : (+f.toPrecision(3)) + '°';
  const f0 = ok.reduce((b, f) => Math.abs(f.H) < Math.abs(b.H) ? f : b);
  const rows = [
    ['Swept', A.srcName + ', ' + A.fields.length + ' fields to ' + (A.point ? '±' + fmtLen(A.max) + ' object height' : '±' + A.max + '°') + ', ' + A.rays + ' rays each, at ' + (+A.nm.toPrecision(5)) + ' nm'],
    ['Aperture', 'NA ' + (+f0.na.toPrecision(3)) + ' (f/' + (+(1 / (2 * Math.tan(Math.asin(Math.min(0.999, f0.na / f0.nImg))))).toPrecision(3)) + ') on axis; exit pupil ' + fmtLen(f0.R) + ' back'],
  ];
  if (A.seidel) {
    const S = A.seidel;
    rows.push(['Seidel', 'W040 ' + w(S.W040) + ' spherical · W131 ' + w(S.W131) + ' coma · W22T ' + w(S.W22T) + ' astigmatism and field curvature · W311 ' + w(S.W311) + ' distortion · W020 ' + w(S.W020) + ' focus on axis']);
    rows.push(['Distortion', (+S.distPct.toPrecision(3)) + '% at the edge of the field']);
    rows.push(['Best focus', bestFocusSaid(ok, f0, fld)]);
  }
  const dl = h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)]));
  const tab = h('table', { class: 'rt-sens' }, h('tr', null, ...['Field', 'Distortion', 'RMS spot', 'Best focus', 'RMS W', 'Strehl'].map(t => h('th', null, t))));
  for (const f of A.fields) tab.append(h('tr', null, h('td', { class: 'n' }, fld(f.f)),
    ...(f.ok ? [(+f.distPct.toPrecision(3)) + '%', fmtLen(f.rms), (f.dz >= 0 ? '+' : '−') + fmtLen(Math.abs(f.dz)), w(f.rmsW), f.rmsWbest < 0.25 ? (+f.strehl.toPrecision(3)).toString() : '–']
      : ['too few rays', '', '', '', '']).map(t => h('td', { class: 'n' }, t))));
  const zt = h('table', { class: 'rt-sens' }, h('tr', null, h('th', null, 'Field'), ...ok[0].zern.slice(1).map(z => h('th', { title: z.what }, z.name + ' ' + z.what))));
  for (const f of ok) zt.append(h('tr', null, h('td', { class: 'n' }, fld(f.f)), ...f.zern.slice(1).map(z => h('td', { class: 'n' }, w(z.c)))));
  const scroll = t => h('div', { style: 'overflow-x:auto;max-width:100%' }, t);
  return [dl, scroll(tab), helpLine('Best focus, Strehl ratio and Zernike terms (in waves):', ['Best focus: how far before the screen (+) the fan is narrowest. Strehl ratio from the RMS wavefront error about the best focus, exp(−(2πσ)²), where that is small. Zernike terms along the meridian, in waves:'], 'note'), scroll(zt)];
}
/* a plot with nothing in it: why, in words, where the plot would be ('' puts the plot back, before it is measured to be
   drawn). Under the empty axes and their buttons it was missed. */
function plotNone(cv, note, why) {
  const frame = cv.parentElement;
  if (!cv._none) frame.before(cv._none = h('p', { class: 'rt-plotnone' }));
  setProp(cv._none, 'hidden', !why); setProp(frame, 'hidden', !!why); sayText(cv._none, why); sayText(note, '');
}
function drawAberPlot(cv, note, el) {
  plotNone(cv, note, '');
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, c = cv.getContext('2d');
  cv._full = null; cv._csv = null; cv._at = null;
  const A = aberrations(el), view = vs(el).aberView;
  const ok = A ? A.fields.filter(f => f.ok) : [];
  if (!ok.length) { plotNone(cv, note, A ? 'Too few rays reach this screen.' : (tabWhy(el).aber || 'No rays of a fan reach this screen') + '.'); return; }
  const fT = A.point ? { kind: 'len', title: 'object height' } : { kind: 'plain', title: 'field angle, °' };
  const col = H => { const t = (H + 1) / 2; return 'hsl(' + Math.round(220 - 220 * t) + ',70%,' + (45 - 10 * Math.abs(H)) + '%)'; };
  let series = [], sx, sy, lines = false, text = '';
  if (view === 'spots') {
    series = ok.map(f => ({ H: f.H, pts: f.spot.map(v => [v, f.f]) }));
    sx = { kind: 'len', title: 'from the chief ray' }; sy = fT;
    text = 'Where each ray lands, from the chief ray, one row a field: the full-field spot diagram of the tangential section.';
  } else if (view === 'fan') {
    series = ok.map(f => ({ H: f.H, pts: f.rho.map((r, i) => [r, f.spot[i]]) })); lines = true;
    sx = { kind: 'plain', title: 'pupil, ρ' }; sy = { kind: 'len', title: 'landing point from the chief ray' };
    text = 'Transverse ray aberration against pupil coordinate, a line a field.';
  } else if (view === 'wave') {
    series = ok.map(f => ({ H: f.H, pts: f.rho.map((r, i) => [r, f.W[i]]) })); lines = true;
    sx = { kind: 'plain', title: 'pupil, ρ' }; sy = { kind: 'plain', title: 'wavefront error, waves' };
    text = 'The wavefront against the sphere about each field’s chief ray landing point, a line a field.';
  } else if (view === 'curv') {
    series = [{ H: 0, pts: ok.filter(f => isFinite(f.curv)).map(f => [f.f, f.dz]) }]; lines = true;
    sx = fT; sy = { kind: 'len', title: 'best focus before the screen' };
    text = 'The tangential field curve: where each field’s fan is narrowest, before the screen (+) or past it.';
  } else if (view === 'dist') {
    series = [{ H: 0, pts: ok.map(f => [f.f, f.distPct]) }]; lines = true;
    sx = fT; sy = { kind: 'plain', title: 'distortion, %' };
    text = 'The chief ray’s height against the paraxial one, as a percentage of it.';
  } else {
    series = [{ H: 0, name: 'at the screen', pts: ok.map(f => [f.f, f.rmsW]) }, { H: 1, name: 'at best focus', pts: ok.map(f => [f.f, f.rmsWbest]) }]; lines = true;
    sx = fT; sy = { kind: 'plain', title: 'RMS wavefront error, waves' };
    text = 'RMS wavefront error at the screen and at each field’s best focus; 0.07 waves is the Maréchal criterion for diffraction-limited.';
  }
  const all = series.flatMap(S => S.pts).filter(q => isFinite(q[0]) && isFinite(q[1]));
  if (!all.length) { plotNone(cv, note, 'Nothing to show.'); return; }
  plotCsv(cv, plotName(el, ABER_PLOTS, view), ['x', 'y', 'field'], series.flatMap(S => S.pts.map(q => [q[0], q[1], S.H])));
  let x0 = Math.min(...all.map(q => q[0])), x1 = Math.max(...all.map(q => q[0])), y0 = Math.min(...all.map(q => q[1])), y1 = Math.max(...all.map(q => q[1]));
  if (x1 - x0 < 1e-12) { const m = Math.abs(x0) * 0.1 + 1e-6; x0 -= m; x1 += m; }
  if (y1 - y0 < 1e-12) { const m = Math.abs(y0) * 0.1 + 1e-6; y0 -= m; y1 += m; }
  // (room for the dots at the edges, which were half cut off)
  { const m = (x1 - x0) * DOT_ROOM; if (!lines) { x0 -= m; x1 += m; } }
  if (view === 'spots') { const m = (y1 - y0) / Math.max(2, ok.length - 1) * 0.6; y0 -= m; y1 += m; }
  const Z = plotZoom(el, 'aber-' + view), [xa, xb] = zoomRange(Z, 'x', x0, x1), [ya, yb] = zoomRange(Z, 'y', y0, y1);
  // which line is which: a field's angle or object height, or the name of its curve
  const fName = v => (A.point ? fmtLen(v) : (+v.toPrecision(3)) + '°'), said = S => S.name || fName(ok.find(f => f.H === S.H).f);
  for (const S of series) S.colour = series.length === 1 ? getCss('--jek-cyan') : col(S.H);
  const K = keyRows(c, w, lines ? series.map(S => ({ name: series.length > 1 ? said(S) : '', colour: S.colour })) : []), hgt = 200 + K.h;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
  const Ar = plotArea(c, w, hgt, [ya, yb], sy, { top: K.top });
  cv._area = Ar; cv._full = { x: [x0, x1], y: [y0, y1] };
  const X = v => Ar.l + (v - xa) / (xb - xa) * Ar.w, Y = v => Ar.t + Ar.h - (v - ya) / (yb - ya) * Ar.h;
  c.save(); c.beginPath(); c.rect(Ar.l, Ar.t - 3, Ar.w + 3, Ar.h + 6); c.clip();
  if (ya < 0 && yb > 0) { c.strokeStyle = inkA(0.15); c.beginPath(); c.moveTo(Ar.l, Y(0)); c.lineTo(Ar.l + Ar.w, Y(0)); c.stroke(); }
  for (const S of series) {
    c.strokeStyle = S.colour; c.fillStyle = S.colour; c.lineWidth = 1.4;
    if (lines) { c.beginPath(); S.pts.forEach(([x, y], i) => { if (i) c.lineTo(X(x), Y(y)); else c.moveTo(X(x), Y(y)); }); c.stroke(); }
    if (!lines || series.length === 1) for (const [x, y] of S.pts) { c.beginPath(); c.arc(X(x), Y(y), view === 'spots' ? 1.6 : 2.2, 0, 2 * Math.PI); c.fill(); }
  }
  c.restore();
  drawCurveKey(c, K);
  drawAxes(c, Ar, [xa, xb], [ya, yb], sx, sy, { titleAt: K.titleAt });
  // (a curve's points can be far apart: the nearest, however far)
  const near = series.flatMap(S => S.pts.map(([x, y]) => ({ px: X(x), py: Y(y), say: () => (lines ? (series.length > 1 ? said(S) + ', ' : '') + nameSaid(x, sx) + ': ' + valueSaid(y, sy) : pointSaid(x, y, sx, sy)) })));
  cv._at = (x, y) => nearestSaid(near, x, y, lines ? 400 : 16);
  cv._reads();
  updateSyncButtons();
  sayText(note, text);
}

/* a dot's room inside a plot's edges, as a share of its range; and a plotted point in words, each figure after its axis's name */
const DOT_ROOM = 0.04;
const valueSaid = (v, s) => (s.kind === 'len' ? fmtLen(v) : (+v.toPrecision(4)) + ((/, ([^,ρ]*)$/.exec(s.title || '') || [])[1] || '').replace(/^(?!°)(?=.)/, ' '));
const nameSaid = (v, s) => (s.title || 'position').replace(/, [^,]*$| \(.*$/, '') + ' ' + valueSaid(v, s);
const pointSaid = (x, y, sx, sy) => nameSaid(x, sx) + ', ' + nameSaid(y, sy);
/* how far across its source's beam each ray left it, from −1 at one edge to 1 at the other: the pupil a ray fan is drawn
   against (a lamp's rays, which leave in every direction from all over its face, are in the order they were sent) */
function pupilOf(hits) {
  const kept = new Map();
  return t => {
    const sid = t.sid || t.id.split(':')[0];
    if (!kept.has(sid)) {
      const s = getEl(sid), at = new Map();
      if (s && s.type === 'source' && !lampEmits(s)) for (const [p, , i] of rayPattern(s, s.rays)) at.set(i, 2 * p);
      const n = Math.max(...hits.filter(q => (q.sid || q.id.split(':')[0]) === sid).map(q => q.k));
      kept.set(sid, k => (at.has(k) ? at.get(k) : n > 0 ? 2 * k / n - 1 : 0));
    }
    return kept.get(sid)(t.k);
  };
}
/* an unpolarised source sends each ray as two halves, one polarised up (s) and one in the bench plane (p): which this is */
const rayHalf = t => { const s = getEl(t.sid || t.id.split(':')[0]); return s && s.type === 'source' && sourcePol(s).length === 2 ? (/:1(@|$)/.test(t.fam) ? 'p' : 's') : ''; };

function drawRayPlot(cv, note, el) {
  plotNone(cv, note, '');
  const all = (lastTrace.screens[el.id] || []).filter(t => !t.chief);
  if (hooks.figWaits(el)) { plotNone(cv, note, 'Its light is being worked out\u2026'); return; }
  const st = screenStats(el);
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth || 280, hgt = 170;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr);
  cv.style.height = hgt + 'px';
  const c = cv.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, hgt);
  cv._full = null; cv._csv = null; cv._at = null;
  updateSyncButtons();
  if (!all.length || !st || st.empty) { plotNone(cv, note, (tabWhy(el).rays || 'Nothing has reached this screen') + '.'); return; }

  const lam = (st.nm || 633) * 1e-6;
  const centroid = st.centroid;

  const Z = plotZoom(el, 'ray-' + vs(el).rayView);
  let pts = [], xl = 'position (mm)', yl = '', sx = { kind: 'len' }, sy = { kind: 'plain' };
  if (vs(el).rayView === 'spot') {
    // where each ray lands on the face, across it and up it (up is the beam height on a 2D bench)
    pts = all.map(t => [t.y, t.z || 0, t]); xl = 'across (mm)'; yl = 'up (mm)'; sx = { kind: 'len', title: 'across' }; sy = { kind: 'len', title: 'up' };
  } else if (vs(el).rayView === 'power') {
    const mw = lampRays(el), some = mw.some(t => t.w > 0);       // (in mW, what its source sends out shared among its rays)
    pts = all.map((t, i) => [t.y, some ? mw[i].w : t.w, t]); yl = 'power per ray' + (some ? ' (mW)' : ''); sy.title = 'power per ray' + (some ? ', mW' : '');
  } else if (vs(el).rayView === 'phase') {
    pts = all.map(t => [t.y, ((t.opl / ((t.nm || st.nm) * 1e-6)) % 1 + 1) % 1, t]); yl = 'phase (waves, wrapped)'; sy.title = 'phase, waves (wrapped)';
  } else if (vs(el).rayView === 'wave') {
    const front = all.filter(t => t.nm === st.nm);
    const L = front.map(t => t.opl + t.n * (centroid - t.y) * t.dly);
    const mean = L.reduce((a, b) => a + b, 0) / (L.length || 1);
    pts = front.map((t, i) => [t.y, (mean - L[i]) / lam, t]);           // (positive where it leads, as on the Aberrations tab)
    yl = 'wavefront error (waves)'; sy.title = 'wavefront error, waves';
  } else if (vs(el).rayView === 'fan') {
    const pupil = pupilOf(all);
    pts = all.map(t => [pupil(t), t.y - centroid, t]); xl = 'pupil (−1 to 1)'; yl = 'position from centroid (mm)';
    sx = { kind: 'plain', title: 'pupil (−1 to 1)' }; sy = { kind: 'len', title: 'from the centroid' };
  } else if (vs(el).rayView === 'angle') {
    pts = all.map(t => [t.y, Math.asin(clamp(t.dly, -1, 1)) / deg, t]); yl = 'angle from the normal (deg)'; sy.title = 'angle from the normal, °';
  } else {
    pts = all.map(t => [t.y, t.opl, t]); yl = 'optical path (mm)'; sy = { kind: 'len', title: 'optical path' };
  }
  pts = pts.filter(q => isFinite(q[0]) && isFinite(q[1]));
  if (!pts.length) { plotNone(cv, note, 'That plot has nothing to show for these rays.'); return; }
  // (an unpolarised ray's two halves land as one, but each has a power of its own: told apart on that plot)
  const split = vs(el).rayView === 'power' && pts.some(q => rayHalf(q[2]));
  plotCsv(cv, plotName(el, RAY_PLOTS, vs(el).rayView), [xl, yl, ...(st.mixed ? ['wavelength (nm)'] : []), ...(split ? ['half'] : [])], pts.map(([x, y, t]) => [x, y, ...(st.mixed ? [t.nm] : []), ...(split ? [rayHalf(t)] : [])]));

  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 < 1e-12) { x0 -= 1; x1 += 1; }
  // (a fan has no height of its own: a spot's own width, up as across, or its view was 0.2 mm whatever its size)
  const flat = vs(el).rayView === 'spot' && x1 - x0 > 1e-9 && y1 - y0 < 1e-12;
  if (flat) { const m = (x1 - x0) / 8; y0 -= m; y1 += m; }
  if (y1 - y0 < 1e-12) { y0 -= Math.abs(y0 || 1) * 0.1 + 1e-9; y1 += Math.abs(y1 || 1) * 0.1 + 1e-9; }
  // (room for the dots at the edges, which were half cut off)
  { const mx = (x1 - x0) * DOT_ROOM, my = (y1 - y0) * DOT_ROOM; x0 -= mx; x1 += mx; y0 -= my; y1 += my; }
  // (a spot's shape is its own: the full view as many millimetres to a pixel up as across, about the middle of the spot;
  // twice, as the labels up the side are measured over the range they are for)
  if (vs(el).rayView === 'spot') for (let k = 0; k < 2; k++) {
    const B = plotArea(c, w, hgt, [y0, y1], sy), s = Math.max((x1 - x0) / B.w, (y1 - y0) / B.h) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    x0 = mx - s * B.w; x1 = mx + s * B.w; y0 = my - s * B.h; y1 = my + s * B.h;
  }
  const [xa, xb] = zoomRange(Z, 'x', x0, x1), [ya, yb] = zoomRange(Z, 'y', y0, y1);
  const K = keyRows(c, w, split ? [{ name: 's half', dot: true, colour: getCss('--jek-cyan') }, { name: 'p half', ring: true, colour: getCss('--jek-cyan') }] : []);
  const A = plotArea(c, w, hgt, [ya, yb], sy, { top: K.top });
  cv._area = A; cv._full = { x: [x0, x1], y: [y0, y1] };
  const X = v => A.l + (v - xa) / (xb - xa) * A.w;
  const Y = v => A.t + A.h - (v - ya) / (yb - ya) * A.h;
  c.save(); c.beginPath(); c.rect(A.l, A.t - 3, A.w + 3, A.h + 6); c.clip();
  if (ya < 0 && yb > 0) {
    c.strokeStyle = inkA(0.15);
    c.beginPath(); c.moveTo(A.l, Y(0)); c.lineTo(A.l + A.w, Y(0)); c.stroke();
  }
  // (light of more than one wavelength: each in its own colour)
  c.fillStyle = getCss('--jek-cyan');
  for (const [x, y, t] of pts) { const px = X(x), py = Y(y); if (st.mixed) c.fillStyle = wavelengthColour(t.nm); if (px < A.l - 3 || px > A.l + A.w + 3) continue; c.beginPath();
    if (split && rayHalf(t) === 'p') { c.strokeStyle = c.fillStyle; c.lineWidth = 1.2; c.arc(px, py, 3.4, 0, Math.PI * 2); c.stroke(); } else { c.arc(px, py, 1.8, 0, Math.PI * 2); c.fill(); } }
  c.restore();
  drawCurveKey(c, K);
  drawAxes(c, A, [xa, xb], [ya, yb], sx, sy, { titleAt: K.titleAt });
  const near = pts.map(([x, y, t]) => ({ px: X(x), py: Y(y), say: () => pointSaid(x, y, sx, sy) + (split && rayHalf(t) ? ' (' + rayHalf(t) + ' half)' : '') + (st.mixed ? ', ' + (+t.nm.toPrecision(6)) + ' nm' : '') }));
  cv._at = (x, y) => nearestSaid(near, x, y);
  cv._reads();
  updateSyncButtons();
  // (the words give a length in the unit its axis is in; the CSV keeps to mm)
  const inUnit = (t, s, a, b) => (s.kind === 'len' ? t.replace(/\(mm\)$/, '(' + axisUnit('len', a, b) + ')') : t);
  const nRays = rayCount(pts.map(q => q[2]));                  // (an unpolarised ray's s and p halves are one ray, as the Readout counts it)
  sayText(note, inUnit(yl, sy, ya, yb) + ' against ' + inUnit(xl, sx, xa, xb) + ', ' + nRays + (nRays === 1 ? ' ray' : ' rays') +
    (st.mixed && vs(el).rayView === 'wave' ? ', ' + (+st.nm.toPrecision(6)) + ' nm only' : '') + '.' +
    (vs(el).rayView === 'spot' ? (all.some(t => t.z) ? ' Every ray is traced exactly in 3D, up and down as across, so the spot shows the aberrations as they are.'
      : ' Every ray lands at the beam height: give a source a pattern across the beam (a cross, a grid or hexapolar rings, with the 3D view on) to spread them up and down.') : ''));
  // (longer words of their own, so that the line above stays short enough to be shown under the plot)
  if (note._more) sayText(note._more, split ? 'This light is unpolarised, so each ray is two dots, each with half of the power it was sent with: a dot for the half polarised up from the bench (s), a ring for the half polarised in the bench plane (p).'
    : vs(el).rayView === 'fan' ? 'The pupil here is the source\u2019s beam: \u22121 and 1 are the rays that left its two edges.' : '');
}

/* a part's data saved from beside a plot's own PNG and CSV: the same small button, in words that say it is not this
   plot's numbers alone */
const dataBtn = (el, cls = 'rt-zb') => h('button', { class: cls, type: 'button', title: 'One file of the rays this ' + el.type + ' records, its binned intensity and, in the diffracted field, its profile, enclosed energy and MTF. The maps are not in it: save each by CSV, beside its plot',
  onclick: () => exportScreen(el) }, 'All ' + el.type + ' data (CSV)');
function screenPlots(el) {
  panel.append(propTable(el, [{ name: 'MTF quoted at', path: 'mtfFreq', unit: 'lp/mm' },
    { name: 'Focus model', choose: [['auto', 'Vector when steep'], ['on', 'Always vector'], ['off', 'Paraxial only']], get: () => el.vectorFocus, set: v => { el.vectorFocus = v; },
      title: 'How a steep focus is worked out: the vector model once the beam\u2019s NA is above 0.3, always, or the paraxial one only' }]));
  diffractionSection(el, dataBtn(el));
}

/* a surface's coating, the list alone (the lens's face table) */
export function coatingSelect(el, holder, label) {
  return selectBox(coatingOptions(el, true, holder), () => coatingValue(el, holder), v => setCoating(el, holder, v), { aria: label || 'Coating', asks: coatAsks });
}
/* what is chosen in another window, or fetched: nothing changes until it comes (ui/panel.js selectBox) */
const coatAsks = v => v === 'design' || v === 'filmfile' || v.startsWith('film:');
function coatingOptions(el, short, holder) {
  return [['bare', short ? 'Uncoated' : el.mmw ? 'Uncoated face (its own reflection)' : 'Uncoated (about 4% a face)'], ['ar', 'AR coated'], ['band', 'Coated over a band'],
    ['custom', 'Custom reflectance'], ...ownFilm(holder), ['stack', 'Thin-film stack'], ['mirror', 'Mirror coating'], ['hr', short ? 'Dielectric HR' : 'Dielectric HR (over a band)'], ...(el.mmw ? [['match', short ? 'Matching layer' : 'Matching layer (\u03bb/4 at the bench frequency)']] : []),
    ['design', el.mmw ? 'Design a matching layer\u2026' : 'Design a coating\u2026'], ...(hooks.keptCoatings ? hooks.keptCoatings().map(k => ['kept:' + k.id, '\u2605 ' + k.name]) : []),
    // JEKfilm's coatings: those in the bench's cloud folder, the one this face is linked to, and a .jekfilm file
    ...filmOptions(holder), ...(hooks.filmFileOn ? [['filmfile', 'A coating from a file (.coat)\u2026']] : [])];
}
/* a face's own copy of a designed coating, by its name (no link: put on from the designer, or from a file) */
const filmCopy = c => !!(c && c.mode === 'stack' && !c.src && c.film && c.label);
const ownFilm = holder => (filmCopy(holder && holder.coat) ? [['filmcopy', '\u25c6 ' + holder.coat.label + ' (a copy)']] : []);
/* the ◆ entries: each JEKfilm coating in the cloud bench's folder, and the face's own linked one if it is elsewhere */
function filmOptions(holder) {
  const list = hooks.filmFolder ? hooks.filmFolder() : [], src = holder && holder.coat && holder.coat.src;
  const out = list.map(f => ['film:' + f.id, '\u25c6 ' + f.name + ' (Coating designer)']);
  // (one taken off a face here this visit is still to be had, where the bench has no folder to list it from)
  for (const f of hooks.filmLeft ? hooks.filmLeft() : []) if (!list.some(x => x.id === f.id) && !(src && src.id === f.id)) out.push(['film:' + f.id, '\u25c6 ' + f.name + ' (Coating designer)']);
  if (src && !list.some(f => f.id === src.id)) out.push(['film:' + src.id, '\u25c6 ' + (holder.coat.label || 'Coating') + ' (Coating designer)']);
  return out;
}
const coatingValue = (el, holder) => (holder.coat.src ? 'film:' + holder.coat.src.id : filmCopy(holder.coat) ? 'filmcopy' : holder.coat.label === 'Matching layer' && el.mmw ? 'match' : holder.coat.mode === 'band' && holder.coat.label === 'Dielectric HR' ? 'hr' : holder.coat.mode);
export function setCoating(el, holder, v) {
  const keep = holder.coat || {};
  if (v === 'filmcopy') return;
  // the coating design workspace, on this face; a coating kept by name there, written here
  // RF's matching layer in JEKray's own coating workspace; an optical face's coating in JEKfilm, which sends it back to this face
  if (v === 'design') { const from = { el, holder, label: el.name + (el.type === 'lens' ? ', surface ' + (el.surfaces.indexOf(holder) + 1) : '') }; if (el.mmw) { if (hooks.openCoatDesign) hooks.openCoatDesign(from); } else if (hooks.designInFilm) hooks.designInFilm(from); return;
  } else if (v.startsWith('kept:')) { const k = (hooks.keptCoatings ? hooks.keptCoatings() : []).find(q => 'kept:' + q.id === v); if (k) holder.coat = normCoat(k.coat); return; }
  // a JEKfilm coating: from the cloud folder (fetched, then put on), or from a file; the face linked to one already keeps it
  if (v.startsWith('film:')) { if (!(keep.src && 'film:' + keep.src.id === v) && hooks.useFilmOn) hooks.useFilmOn(holder, v.slice(5)); return; }
  if (v === 'filmfile') { if (hooks.filmFileOn) hooks.filmFileOn(holder); return; }
  if (hooks.filmOff) hooks.filmOff(keep);
  if (v === 'match') { holder.coat = matchLayer(refIndex((el.materials || [])[0] || { glass: 'HDPE' }, benchNms()[0]), benchNms()[0]); return; }
  // a mirror coating (ideal, or a metal's reflectance), or a dielectric high reflector over a band (bare glass outside it)
  if (v === 'mirror') { holder.coat = normCoat({ mode: 'mirror', metal: keep.metal || 'ideal' }); return; }
  if (v === 'hr') { const nm = benchNms()[0]; holder.coat = normCoat({ mode: 'band', R: 99.9, lo: Math.round(nm * 0.85), hi: Math.round(nm * 1.15), label: 'Dielectric HR' }); return; }
  holder.coat = normCoat({ mode: v, R: v === 'ar' ? 0.5 : keep.R, design: keep.design, layers: keep.layers,
    lo: keep.lo, hi: keep.hi, label: keep.label });     // no src: a stack chosen plainly is this face's own, to edit
  if (v === 'stack' && !holder.coat.layers.length) holder.coat.layers = withFilms(coatPreset('mgf2', holder.coat.design), holder.coat.design);
}
/* A mirror's coating (core/mirror-coat.js), as rows of its table: the choice, then what it reflects. Set by hand (no
   coating: its reflectance and what it passes, the same at every wavelength), a protected metal, a dielectric mirror
   (over a band, or a stack of its own), or a coating from JEKfilm. What the chosen coating takes (its layers, its band)
   follows the table, as a lens face's does: mirrorCoatDetail. */
export function mirrorCoatRows(el) {
  const nm = benchNms()[0], hr = () => normCoat({ mode: 'stack', design: Math.round(nm), label: 'Dielectric mirror', layers: withFilms(coatPreset('hr', Math.round(nm)), Math.round(nm)) });
  const prot = () => { const c = el.coat; if (!c || c.src || c.mode !== 'stack') return null; const m = Object.keys(PROTECTED).find(k => PROTECTED[k] === c.label); return m ? 'prot:' + m : null; };
  const opts = [['hand', 'Set by hand'], ...Object.entries(PROTECTED).map(([m, n]) => ['prot:' + m, n]), ['hr', 'Dielectric HR (over a band)'], ...ownFilm(el), ['stack', 'Thin-film stack'],
    ['design', 'Design a coating\u2026'], ...filmOptions(el), ...(hooks.filmFileOn ? [['filmfile', 'A coating from a file (.coat)\u2026']] : [])];
  const get = () => (!el.coat ? 'hand' : prot() || coatingValue(el, el));
  const set = v => {
    if (!coatAsks(v) && hooks.filmOff) hooks.filmOff(el.coat);
    if (v === 'hand') { delete el.coat; return; }
    if (v.startsWith('prot:')) { el.coat = normCoat(protectedCoat(v.slice(5))); return; }
    if (v === 'stack') { el.coat = hr(); return; }
    setCoating(el, el, v);
  };
  const pc = v => (100 * v >= 99.995 ? '100' : (100 * v).toFixed(100 * v >= 99 ? 2 : 1));
  const seen = benchNms()[0], at = c => { const F = mirrorCoatAmps(el.coat, c, seen, false); return [cabs2(F.rs), cabs2(F.rp), cabs2(F.ts), cabs2(F.tp)]; };
  return [
    { name: 'Coating', choose: opts, get, set, opts: { asks: coatAsks }, title: 'What its face is coated with. Set by hand: a reflectance and what it passes, the same at every wavelength and angle. A protected metal or a dielectric mirror: traced from its layers on glass, so what it reflects changes with the wavelength, the angle and the polarisation.' },
    ...(el.coat ? [
      { name: 'Reflects at ' + fmtWl(seen), unit: '%', read: () => pc(at(1)[0]), title: 'Square on, at the bench\u2019s first wavelength, from its layers.' },
      { name: 'At 45\u00b0, s / p', unit: '%', read: () => { const r = at(Math.SQRT1_2); return pc(r[0]) + ' / ' + pc(r[1]); }, title: 'Light polarised across the plane of incidence (s) and in it (p), met at 45\u00b0, at ' + Math.round(seen) + ' nm.' },
      { name: 'Passes at ' + fmtWl(seen), unit: '%', read: () => { const r = at(1); return pc((r[2] + r[3]) / 2); }, title: 'Square on. What goes through into its glass; the rest of what is not reflected is absorbed in the coating. The glass\u2019s back face is taken as anti-reflection coated, so nothing is lost there: a plain back would send about 4% back.' },
    ] : [
      { name: 'Reflectance', path: 'reflect', unit: '%', dflt: 100 },
      { name: 'Passes through', path: 'transmit', unit: '%', dflt: null, opts: { placeholder: 'the rest', blank: null }, title: 'What is neither reflected nor passed is absorbed. Blank: all that is not reflected passes.' },
    ]),
  ];
}
/* what a mirror's chosen coating takes: its layers or its band, and a JEKfilm coating's note */
export const mirrorCoatDetail = el => (el.coat ? coatingRows(el, el, null, { noSelect: true }) : null);
/* a surface's coating: its list (unless opts.noSelect: the list is elsewhere) and what the coating chosen takes */
export function coatingRows(el, holder, label, opts = {}) {
  const box = h('div', null);
  const rows = h('div', { class: 'rt-rows', style: opts.noSelect ? '' : 'margin-top:0.6rem' });
  if (!opts.noSelect) rows.append(selectField(label || 'Coating', coatingOptions(el, false, holder), () => coatingValue(el, holder), v => setCoating(el, holder, v), { wide: holder.coat.mode === 'bare' || !!holder.coat.src || filmCopy(holder.coat), asks: coatAsks }));
  if (holder.coat.mode === 'ar' || holder.coat.mode === 'custom') rows.append(param('Reflectance (%)', el, coatPath(el, holder) + '.R'));
  if (holder.coat.mode === 'mirror') {
    rows.append(selectField('Metal', Object.entries(MIRROR_METALS), () => holder.coat.metal, v => { holder.coat = normCoat(Object.assign({}, holder.coat, { metal: v })); }));
    box.append(h('p', { class: 'note', style: 'margin-top:0.4rem' }, 'A mirror: the light reflects and none passes; ' + (holder.coat.metal === 'ideal' ? 'all of it, at every wavelength.' : MIRROR_METALS[holder.coat.metal] + ' reflects ' + (100 * mirrorR(holder.coat, benchNms()[0])).toFixed(1) + '% at ' + benchNms()[0] + ' nm and absorbs the rest.')));
  }
  if (holder.coat.mode === 'band') {
    const base = coatPath(el, holder);
    rows.append(param('Reflectance in band (%)', el, base + '.R', { wide: true }),
      param('From (nm)', el, base + '.lo'), param('To (nm)', el, base + '.hi'));
  }
  box.append(rows);
  if (holder.coat.mode === 'band') {
    box.append(h('p', { class: 'note', style: 'margin-top:0.4rem' },
      (holder.coat.label ? holder.coat.label + '. ' : '') +
      'Inside the band the surface reflects this much; outside it the coating is ignored and the bare glass is traced.'));
  }
  if (holder.coat.src) box.append(filmNote(holder));
  else if (holder.coat.mode === 'stack') box.append(stackRows(el, holder));
  const sn = holder.coat.mode === 'stack' ? filmSubNote(el, holder) : null; if (sn) box.append(sn);
  if (holder.coat.mode === 'stack') box.append(...indexNote(holder.coat));
  return box;
}

/* the glass behind a face: a lens's first or last surface its outer glass, any other part its material; a cemented
   surface inside a lens has glass on both sides, so none */
function faceGlass(el, holder) {
  if (el.type === 'mirror') return MIRROR_SUB;            // (a mirror's coating is on its glass substrate: core/mirror-coat.js)
  if (el.type !== 'lens') return el.material || null;
  const i = el.surfaces.indexOf(holder), m = el.materials || [];
  return i === 0 ? m[0] || null : i === el.surfaces.length - 1 ? m[m.length - 1] || null : null;
}
/* what a stack's indices are: which layers have one at every wavelength, a film whose table the bench's light is beyond,
   and where the films' own are from */
function indexNote(coat) {
  const nms = benchNms(), N = indexNotes(coat.layers, nms.length ? [{ word: 'the light on this bench', lo: Math.min(...nms), hi: Math.max(...nms) }] : []), say = (t, cls) => h('p', { class: 'note' + (cls || ''), style: 'margin-top:0.4rem' }, t);
  return [...N.beyond.map(t => say(t, ' rt-filmbeyond')), ...(N.fixed ? [say(N.fixed, ' rt-filmfixed')] : []), ...(N.sources.length ? [say('Published films. ' + N.sources.join(' ') + ' A coater\u2019s own films will differ.', ' rt-filmsource')] : [])];
}
/* the two glasses a cemented surface inside a lens stands between, in order; null for a face against air */
function innerGlasses(el, holder) {
  const i = el.type === 'lens' ? el.surfaces.indexOf(holder) : -1, m = el.materials || [], a = m[i - 1], b = m[i];
  return i > 0 && a && b && a.glass !== 'AIR' && b.glass !== 'AIR' ? [a, b] : null;
}
function filmSubNote(el, holder) {
  const c = holder.coat, inner = innerGlasses(el, holder), at = m => refIndex(m, c.design);
  const [thin, g] = inner ? (at(inner[0]) <= at(inner[1]) ? inner : [inner[1], inner[0]]) : [null, faceGlass(el, holder)];
  if (!c.sub || !g) return null;
  const nFace = at(g), nThin = thin ? at(thin) : 1, cost = filmSubCost(c, nFace, nThin), from = c.sub.from || 1;
  if (!cost) return null;
  const pc = v => (100 * v < 0.01 ? (100 * v).toExponential(1) : (+(100 * v).toPrecision(3)).toString()) + ' %';
  return h('p', { class: 'note rt-filmsub', style: 'margin-top:0.4rem' },
    'Designed on ' + (c.sub.name || 'a substrate') + ' (n ' + c.sub.n.toFixed(4) + ')' + (from > 1.005 ? ' in a medium of n ' + from.toFixed(4) : '') + '; this face is ' + matLabel(g) + ' (n ' + nFace.toFixed(4) + ')' + (thin ? ' against ' + matLabel(thin) + ' (n ' + nThin.toFixed(4) + ')' : '') + '. ' +
    'R at ' + c.design + ' nm, square on: ' + pc(cost.design) + ' as designed, ' + pc(cost.here) + ' on this glass.');
}

/* a face linked to a JEKfilm coating: where it came from, its version, and the ways on (its layers are edited in
   JEKfilm; Thin-film stack in the list makes them this face's own to edit here) */
function filmNote(holder) {
  const c = holder.coat, f = hooks.filmHead ? hooks.filmHead(c.src.id) : null;
  const newer = f && f.version > c.src.v;
  return h('div', { class: 'note rt-filmnote', style: 'margin-top:0.4rem' },
    c.layers.length + (c.layers.length === 1 ? ' layer' : ' layers') + ' at ' + c.design + ' nm, from the coating “' + (c.label || 'coating') + '”, version ' + c.src.v + (newer ? ' (version ' + f.version + ' is saved)' : '') + '. ',
    newer ? h('button', { class: 'rt-link', type: 'button', onclick: () => { if (hooks.updateFilms) hooks.updateFilms([{ id: f.id, name: f.name, from: c.src.v, to: f.version, holders: [holder] }]); } }, 'Update this face') : null,
    newer ? ' ' : null,
    h('button', { class: 'rt-link', type: 'button', onclick: () => { if (hooks.openFilm) hooks.openFilm(c.src.id); } }, newer ? 'Open version ' + f.version + ' in the Coating designer' : 'Open in the Coating designer'),
    newer ? ' ' : null,
    newer ? h('button', { class: 'rt-link', type: 'button', title: 'A copy of the version this face has', onclick: () => { if (hooks.openFilm) hooks.openFilm(c.src.id, c.src.v); } }, 'Open this face\u2019s version ' + c.src.v) : null);
}
function stackRows(el, holder) {
  const base = coatPath(el, holder);
  const coat = holder.coat;
  const box = h('div', { class: 'rt-stack' });
  const pre = h('select', { id: 'rtf' + (setFid(fid + 1)) });
  for (const [v, t] of [['', 'Choose a design\u2026'], ['mgf2', 'MgF2 single layer'], ['vcoat', 'Two-layer V-coat'],
    ['bs5050', 'Three-layer 50:50 splitter'], ['hr', 'HR stack, 6 pairs']]) pre.append(h('option', { value: v }, t));
  pre.value = '';
  pre.addEventListener('change', () => {
    if (!pre.value) return;
    checkpoint();
    coat.layers = withFilms(coatPreset(pre.value, coat.design), coat.design);
    changed(true);
  });
  box.append(h('div', { class: 'rt-rows' },
    param('Design wavelength (nm)', el, base + '.design', { wide: true }),
    h('div', { class: 'rt-f wide' }, h('label', { for: pre.id }, 'Preset'), pre)));

  coat.layers.forEach((L, k) => {
    const sel = h('select', { id: 'rtf' + (setFid(fid + 1)) });
    for (const [v, t] of layerChoices(L, coat.layers, coat.design)) sel.append(h('option', { value: v }, t));
    // a metal (core/metals.js: absorbing, its measured index at each wavelength)
    for (const [m, name] of Object.entries(METAL_NAMES)) sel.append(h('option', { value: 'metal:' + m }, name + ' (metal)'));
    sel.value = layerChoice(L, coat.layers);
    sel.addEventListener('change', () => {
      checkpoint();
      if (sel.value.startsWith('metal:')) { if (!L.metal) L.d = 100; L.metal = sel.value.slice(6); delete L.mat; }
      else coat.layers[k] = chosenLayer(L, sel.value, coat.layers, coat.design);
      changed(true);
    });
    const row = h('div', { class: 'rt-rows rt-layer' },
      h('div', { class: 'rt-f' }, h('label', { for: sel.id }, 'Layer ' + (k + 1) + ' material'), sel),
      param('Thickness (nm)', el, base + '.layers.' + k + '.d', { fmt: v => String(+(+v).toFixed(2)) }),
      h('div', { class: 'rt-inline wide' },
        L.metal ? null : h('button', { class: 'rt-link', type: 'button', onclick: () => { checkpoint(); L.d = qwot(layerN(L, coat.design), coat.design); changed(true); } }, 'Quarter wave'),
        h('button', { class: 'rt-link', type: 'button', onclick: () => { checkpoint(); coat.layers.splice(k, 1); changed(true); } }, 'Remove')));
    box.append(row);
  });
  box.append(h('div', { class: 'rt-inline', style: 'margin-top:0.4rem' },
    h('button', { class: 'rt-link', type: 'button', onclick: () => {
      checkpoint(); coat.layers.push(...withFilms(coatPreset('mgf2', coat.design), coat.design)); changed(true);
    } }, 'Add a layer')));

  const note = h('p', { class: 'note', style: 'margin-top:0.5rem' });
  bindSync(note, () => {
    const nm = refNm();
    const n2 = refIndex(el.type === 'lens' ? (el.materials[0] || { glass: 'AIR' }) : el.type === 'mirror' ? MIRROR_SUB : el.material, nm);
    const rs = stackAmp(coat.layers, 1, n2, 1, nm, 's');
    const R = 100 * (rs[0] * rs[0] + rs[1] * rs[1]);
    sayText(note, 'Layers run from the outside in, and a ray arriving through the glass meets them in reverse. ' +
      'At normal incidence and ' + nm + ' nm this stack reflects ' + (+R.toPrecision(3)) + '%.');
  });
  box.append(note);
  return box;
}

function coatPath(el, holder) {
  if (el.type === 'lens') return 'surfaces.' + el.surfaces.indexOf(holder) + '.coat';
  return holder.path || 'coat';
}

/* a glass's absorption: its own number, or (blank) what its maker's transmission table gives at each wavelength */
export function absorbRow(el, path, m) {
  const maker = !!absorbRange(Object.assign({}, m, { abs: 0 })), k = m.table && m.table.k && m.table.k.some(v => v > 0);
  const row = param('Absorption (per mm)', el, path, { wide: true, blank: 0, fmt: v => (v > 0 ? fmtNum(v) : ''), placeholder: k || maker ? 'table' : 'none' });
  row.title = 'The share of the power the glass takes per mm (Beer and Lambert\u2019s law). ' + (k ? 'Its measured table\u2019s k gives it.' : maker ? 'Blank: from its maker\u2019s transmission table, at each wavelength.' : 'Blank: none, as no transmission table is held for it.');
  return row;
}
export function materialRows(el) {
  const m = el.material;
  const rows = h('div', { class: 'rt-rows', style: 'margin-top:0.6rem' },
    selectField('Material', materialOptions(m), () => glassKey(m.glass) || m.glass, v => {
      if (v === 'import') { askForMaterial(mm => { el.material = mm; changed(true); }); return; }
      if (v === 'search') { askForGlass(k => { checkpoint(); removeSweeps(el, 'material.'); el.material = pickMaterial(k, el.material); changed(true); }); return; }
      removeSweeps(el, 'material.');
      el.material = pickMaterial(v, m);
    }, { wide: m.glass !== 'custom' }));
  const gn = glassNote(m); if (gn) rows.append(gn);
  if (m.glass === 'custom') rows.append(param('Index n', el, 'material.n'));
  if (unknownGlass(m)) rows.append(unknownGlassNote(m));
  rows.append(absorbRow(el, 'material.abs', m));
  return rows;
}
/* where a glass block came from (its index at the light's wavelengths is in its readout) */
export function blockNote(el) {
  return el.source ? h('p', { style: 'margin-top:0.6rem' }, 'Imported from ' + el.source + '.') : '';
}
export const readoutBox = kind => h('div', { class: 'rt-readout', 'data-readout': kind });
/* a receiving horn's frequency sweep (S21 against frequency, the bench traced at each step) and
   its link budget down the strongest beam that reaches it */
function rfReceiverSections(el) {
  panel.append(h('h3', { 'data-side': 'read' }, 'Frequency sweep'));
  panel.append(h('div', { class: 'rt-rows' }, param('Span (% of the frequency)', el, 'mmw.span'), param('Points', el, 'mmw.points')));
  const cv = h('canvas', { height: '190', style: 'width:100%;display:block' });
  const info = h('p', { class: 'note' });
  panel.append(cv, plotSaveRow(cv), info);
  bindSync(cv, () => {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 190, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    // (in the diffracted field each point is a field run of its own: in the worker, the last sweep shown meanwhile)
    const { A: S, busy } = lightMode() === 'field' ? antennaLater(el, 'band') : { A: rfSweep(el), busy: false };
    if (!S && busy) { sayText(info, 'Working out the diffracted field at each frequency\u2026'); return; }
    if (!S) { sayText(info, 'No feed horn on the bench to sweep.'); return; }
    const lo = S.ghz[0], hi = S.ghz[S.ghz.length - 1], vals = S.s21.filter(v => v > -199);
    const top = vals.length ? Math.ceil(Math.max(...vals) / 5) * 5 : 0, bot = Math.max(top - 60, vals.length ? Math.floor(Math.min(...vals) / 5) * 5 : -60);
    const sy = { kind: 'plain', title: 'S21, dB' }, sx = { kind: 'plain', title: 'frequency, GHz' };
    const A = plotArea(c, w, hgt, [bot, top], sy), X = x => A.l + (x - lo) / (hi - lo) * A.w, Y = v => A.t + A.h - (Math.max(bot, Math.min(top, v)) - bot) / (top - bot) * A.h;
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    c.strokeStyle = '#e0a030'; c.lineWidth = 1.5; c.beginPath();
    S.ghz.forEach((x, i) => { const y = Y(S.s21[i]); i ? c.lineTo(X(x), y) : c.moveTo(X(x), y); }); c.stroke();
    // the frequency the bench is at
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(X(S.f0), A.t); c.lineTo(X(S.f0), A.t + A.h); c.stroke(); c.setLineDash([]);
    c.restore();
    drawAxes(c, A, [lo, hi], [bot, top], sx, sy);
    plotCsv(cv, el.name + ' sweep', ['frequency_GHz', 'S21_dB', 'coupling'], () => S.ghz.map((x, i) => [x, S.s21[i], S.eff[i]]));
    const at = S.ghz.reduce((m, x, i) => (Math.abs(x - S.f0) < Math.abs(S.ghz[m] - S.f0) ? i : m), 0);
    sayText(info, 'The power into this horn\u2019s mode over the power the feed horns are set to (the share their modes carry counted), every feed horn swept together; ' + S.ghz.length + ' points, the bench traced at each (' + Math.round(S.ms) + ' ms). At ' + (+S.f0.toPrecision(4)) + ' GHz: ' + S.s21[at].toFixed(2) + ' dB.' + (busy ? ' From before the last change: being worked out again.' : ''));
  });
  panel.append(h('h3', { 'data-side': 'read' }, 'Link budget'));
  const box = h('div', { class: 'rt-readout' });
  panel.append(box);
  bindSync(box, () => {
    const L = linkBudget(el);
    if (!L) { box.replaceChildren(h('p', { class: 'note' }, 'Nothing reaches this horn.')); return; }
    const f = v => (isFinite(v) ? (v > 0 ? '+' : '') + v.toFixed(2) + ' dB' : '\u2212\u221e');
    box.replaceChildren(h('table', null, h('tbody', null,
      ...L.rows.map(r => h('tr', null, h('td', null, r.what + (r.note ? ', ' + r.note : '')), h('td', null, r.note === 'launched' ? fmtDbm(L.inMw) : f(r.db)))),
      h('tr', null, h('td', null, h('b', null, 'Received')), h('td', null, h('b', null, f(L.total) + ', ' + fmtDbm(L.mw)))))),
      helpLine('What each part did to the power, down the strongest beam.', ['Down the strongest beam that reaches it, from the power its horn is set to: the share the horn\u2019s modes carry into the beam, what each part did to the power (a dielectric\u2019s absorption is in the step after it), then the overlap with the receiving horn\u2019s mode.'], 'note'));
  });
}
/* a dielectric face matched at the bench's frequency: a quarter wave of index \u221an */
export function matchLayer(nGlass, nm) {
  const n1 = Math.sqrt(nGlass);
  return normCoat({ mode: 'stack', design: nm, layers: [{ n: n1, d: nm / (4 * n1) }], label: 'Matching layer' });
}
/* a horn's far-field pattern: cuts through it along and across the polarisation and the
   cross-polar field between, in dB against the angle, from the aperture field itself */
function rfPatternSection(el) {
  panel.append(h('h3', { 'data-side': 'read' }, 'Far-field pattern'));
  const cv = h('canvas', { height: '200', style: 'width:100%;display:block' });
  const box = h('div', { class: 'rt-readout' });
  panel.append(cv, plotSaveRow(cv), box);
  bindSync(cv, () => {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 200, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    const lam = hornLam(el), P = hornPattern(el.mmw.kind, el.mmw.a, el.mmw.L, lam), lo = P.th[0], hi = P.th[P.th.length - 1];
    const sy = { kind: 'plain', title: 'dB' }, sx = { kind: 'plain', title: 'angle from the axis, \u00b0' };
    const A = plotArea(c, w, hgt, [-50, 0], sy), X = x => A.l + (x - lo) / (hi - lo) * A.w, Y = v => A.t + A.h - (Math.max(-50, Math.min(0, v)) + 50) / 50 * A.h;
    c.save(); c.beginPath(); c.rect(A.l, A.t, A.w, A.h); c.clip();
    const line = (ys, col, dash) => { c.strokeStyle = col; c.lineWidth = 1.5; c.setLineDash(dash || []); c.beginPath(); P.th.forEach((x, i) => { const y = Y(ys[i]); i ? c.lineTo(X(x), y) : c.moveTo(X(x), y); }); c.stroke(); c.setLineDash([]); };
    line(P.E, '#e0a030'); line(P.H, '#7ee0a1'); line(P.X, 'rgba(255,255,255,0.55)', [3, 3]);
    c.restore();
    drawAxes(c, A, [lo, hi], [-50, 0], sx, sy);
    c.font = '11px system-ui, sans-serif'; c.textAlign = 'left';
    [['E-plane (along the field)', '#e0a030'], ['H-plane', '#7ee0a1'], ['cross-polar, 45\u00b0 plane', 'rgba(255,255,255,0.7)']].forEach(([t, col], k) => { c.fillStyle = col; c.fillText(t, A.l + 8, A.t + 14 + 13 * k); });
    plotCsv(cv, el.name + ' pattern', ['angle_deg', 'E_dB', 'H_dB', 'xpol_dB'], () => P.th.map((x, i) => [x, P.E[i], P.H[i], P.X[i]]));
    const M = hornComps(el.mmw.kind), f1 = v => v === null ? 'none' : v.toFixed(1) + ' dB';
    box.replaceChildren(h('table', null, h('tbody', null,
      h('tr', null, h('td', null, 'Directivity'), h('td', null, P.dir.toFixed(1) + ' dBi')),
      h('tr', null, h('td', null, 'Half-power width, E / H'), h('td', null, P.hpbw[0].toFixed(2) + '\u00b0 / ' + P.hpbw[1].toFixed(2) + '\u00b0')),
      h('tr', null, h('td', null, 'First sidelobe, E / H'), h('td', null, f1(P.lobes[0]) + ' / ' + f1(P.lobes[1]))),
      h('tr', null, h('td', null, 'Cross-polar peak'), h('td', null, P.xpol < -100 ? 'none' : P.xpol.toFixed(1) + ' dB')),
      h('tr', null, h('td', null, 'Gaussicity'), h('td', null, (100 * M.gauss).toPrecision(3) + '% of the power in the fitted Gaussian')),
      h('tr', null, h('td', null, 'Carried on the bench'), h('td', null, M.comps.length === 1 ? 'the Gaussian' : M.comps.length + ' Hermite\u2013Gauss modes, ' + (100 * M.carried).toPrecision(3) + '% of the power' + (M.cross > 1e-4 ? ' (' + (100 * M.cross).toPrecision(2) + '% is cross-polar)' : ''))))),
      h('p', { class: 'note' }, 'The Fourier transform of the field across the aperture (horn type, size and slant length) at ' + fmtWl(lam * 1e6) + ', relative to its peak.'));
  });
}
/* A made-to-order lens's mounting: none, or a flange with bolt holes round its rim */
export function mountSection(el) {
  const dia = () => (el.grin ? el.length : el.diameter);
  panel.append(h('h3', null, 'Mounting'));
  const rows = h('div', { class: 'rt-rows' }, selectField('Mount', [['none', 'None'], ['flange', 'Flange with bolt holes']], () => (el.mount ? 'flange' : 'none'),
    v => { el.mount = v === 'flange' ? normMount({ kind: 'flange' }) : undefined; }, { wide: true }));
  if (el.mount) rows.append(param('Flange width (mm)', el, 'mount.width'), param('Flange thickness (mm)', el, 'mount.thick'),
    param('Bolt holes', el, 'mount.holes'), param('Hole diameter (mm)', el, 'mount.hole'));
  panel.append(rows);
  if (el.mount) {
    const note = h('p', { class: 'note' });
    panel.append(note);
    bindSync(note, () => {
      const m = el.mount; if (!m) return;
      sayText(note, 'Outside diameter ' + (+mountedDia(dia(), m).toFixed(1)) + ' mm' + (m.holes ? '; ' + m.holes + ' holes of ' + m.hole + ' mm on a ' + (+(dia() + m.width).toFixed(1)) + ' mm circle' : '') +
        '. The flange is outside the lens, so the beam is not traced through it: any light past the rim would pass through plastic there.');
    });
  }
}
/* An RF lens as an antenna: its far-field pattern with the horn that feeds it, the horn's own
   (H-plane) dashed beside it, both against their own peak (core/antenna.js) */
export function rfLensPatternSection(el) {
  const head = h('h3', { 'data-side': 'read' }, 'As an antenna'), cv = h('canvas', { height: '200', style: 'width:100%;display:block' }), leg = h('div', { class: 'rt-plotleg' });
  panel.append(head, cv, leg, plotSaveRow(cv));                    // a section of its own (panel.js sectionise)
  bindSync(cv, () => {
    const { A } = antennaLater(el, 'ant'), sec = cv.closest('section');
    if (sec) sec.style.display = A ? '' : 'none';
    if (!A) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 200, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    // the cuts are about the beam the engine follows: shown against the lens's axis
    const X = A.cutX, Y = A.cutY, off = A.beam - (X.peak || 0), hi = X.th[X.th.length - 1] + off, lo = X.th[0] + off;
    const sy = { kind: 'plain', title: 'dB' }, sx = { kind: 'plain', title: 'angle from the axis, °' };
    const P = plotArea(c, w, hgt, [-50, 0], sy), Xp = x => P.l + (x - lo) / (hi - lo) * P.w, Yp = v => P.t + P.h - (Math.max(-50, Math.min(0, v)) + 50) / 50 * P.h;
    const line = (cut, col, dash) => {
      c.strokeStyle = col; c.lineWidth = 1.5; c.setLineDash(dash || []); c.beginPath();
      cut.th.forEach((t, i) => { const y = Yp(cut.db[i]); c[i ? 'lineTo' : 'moveTo'](Xp(t + off), y); }); c.stroke(); c.setLineDash([]);
    };
    c.save(); c.beginPath(); c.rect(P.l, P.t, P.w, P.h); c.clip();
    if (!A.round) line(Y, '#e0a030', [5, 3]);
    line(X, '#e0a030');
    if (A.horn) {                                              // the horn alone, about the way it points
      c.strokeStyle = '#8a929c'; c.setLineDash([2, 3]); c.beginPath();
      for (const sg of [1, -1]) {
        let first = true;
        A.horn.th.forEach((t, i) => { const x = A.feed + sg * t; if (x < lo || x > hi) { first = true; return; } c[first ? 'moveTo' : 'lineTo'](Xp(x), Yp(A.horn.H[i])); first = false; });
      }
      c.stroke(); c.setLineDash([]);
    }
    c.restore();
    drawAxes(c, P, [lo, hi], [-50, 0], sx, sy);
    // the key under the plot, clear of its curves
    leg.replaceChildren(...[['Horn and lens, ' + A.Gdbi.toFixed(1) + ' dBi', '#e0a030', 'solid'], ...(A.round ? [] : [['Across the bench', '#e0a030', 'dashed']]), ...(A.horn ? [['Horn alone, ' + A.hornDbi.toFixed(1) + ' dBi', '#8a929c', 'dotted']] : [])]
      .map(([t, col, st]) => h('span', null, h('i', { style: 'border-top: 2px ' + st + ' ' + col, 'aria-hidden': 'true' }), t)));
    plotCsv(cv, el.name + ' antenna pattern', ['angle_deg', 'bench_plane_dB', 'across_dB'], () => X.th.map((t, i) => [t + off, X.db[i], Y.db[i]]));
  });
  rfLensSteerSection(el);
}
/* steering: the horn moved round the lens, as far away and aimed at its centre, the bench traced
   again at each place (on asking: it takes a few seconds); the scan loss against the beam's direction */
function rfLensSteerSection(el) {
  const head = h('h3', { 'data-side': 'read' }, 'Steering'), cv = h('canvas', { height: '200', style: 'width:100%;display:block' });
  const btn = h('button', { type: 'button', class: 'rt-btn' }, 'Work out the scan'), note = h('p', { class: 'note' }), lobes = h('p', { class: 'note' });
  btn.addEventListener('click', () => { antennaLater(el, 'scan'); syncPanel(); });
  panel.append(head, h('div', { class: 'rt-row' }, btn), cv, plotSaveRow(cv), note, lobes);
  bindSync(cv, () => {
    const has = antennaLater(el, 'ant').A, sec = cv.closest('section');
    if (sec) sec.style.display = has ? '' : 'none';
    const H = antennaHeld(el, 'scan'), C = H && H.A;
    cv.style.display = C && C.length ? '' : 'none';
    if (!C || !C.length) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 200, c = cv.getContext('2d');
    cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hgt);
    const hi = Math.ceil(Math.max(...C.map(p => Math.abs(p.beam)), 1) / 5) * 5, bot = Math.min(-3, Math.floor(Math.min(...C.map(p => p.loss))));
    const sy = { kind: 'plain', title: 'scan loss, dB' }, sx = { kind: 'plain', title: 'beam off the axis, °' };
    const P = plotArea(c, w, hgt, [bot, 0], sy), X = x => P.l + x / hi * P.w, Y = v => P.t + P.h - (Math.max(bot, Math.min(0, v)) - bot) / -bot * P.h;
    c.save(); c.beginPath(); c.rect(P.l, P.t, P.w, P.h); c.clip();
    c.strokeStyle = '#e0a030'; c.lineWidth = 1.5; c.beginPath();
    C.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](X(Math.abs(p.beam)), Y(p.loss))); c.stroke();
    c.fillStyle = '#e0a030'; C.forEach(p => { c.beginPath(); c.arc(X(Math.abs(p.beam)), Y(p.loss), 2.5, 0, 2 * Math.PI); c.fill(); });
    c.restore();
    drawAxes(c, P, [0, hi], [bot, 0], sx, sy);
    plotCsv(cv, el.name + ' steering', ['horn_deg', 'beam_deg', 'scan_loss_dB', 'highest_sidelobe_dB'], () => C.map(p => [p.feed, p.beam, p.loss, p.lobe]));
  });
  bindSync(lobes, () => {});                                       // kept current, so they stay under their plot
  bindSync(note, () => {
    const H = antennaHeld(el, 'scan'), C = H && H.A;
    sayText(btn, C && !H.current ? 'Work it out again' : 'Work out the scan');
    if (!C || !C.length) {
      sayText(note, H && !C ? 'The scan could not be worked out for this bench.' : 'The horn moved round the lens, as far away and aimed at its centre, and the bench traced again at each place: a few seconds.');
      sayText(lobes, ''); return;
    }
    const at = deg => { for (let i = 1; i < C.length; i++) if (C[i].loss < deg) { const f = (deg - C[i - 1].loss) / (C[i].loss - C[i - 1].loss); return Math.abs(C[i - 1].beam + f * (C[i].beam - C[i - 1].beam)); } return null; };
    const b1 = at(-1), b3 = at(-3), end = C[C.length - 1], lob = v => (v === null ? 'none' : v.toFixed(0) + ' dB');
    sayText(note, (H.current ? '' : 'For the bench as it was: it has changed since. ') + 'The horn moved round the lens to ' + end.feed.toFixed(0) + '°, as far away and aimed at its centre; the beam goes to the other side of the axis. ' +
      (b1 !== null ? 'Within 1 dB to ' + b1.toFixed(0) + '°' + (b3 !== null ? ', 3 dB to ' + b3.toFixed(0) + '°' : '') + '.' : 'Within 1 dB over all of it.'));
    sayText(lobes, 'Highest sidelobe ' + lob(C[0].lobe) + ' on the axis, ' + lob(end.lobe) + ' at ' + Math.abs(end.beam).toFixed(0) + '° (each place in the CSV). A longer focal length scans further for the same loss.');
  });
}
/* an RF feed horn, sending or receiving: its frequency and power (a source), its type and size;
   the beam it launches, or takes in, from those (the field across its aperture, as modes) */
export function rfHornPanel(el) {
  const tx = el.type === 'source', rf = el.mmw;
  const reset = () => { el.mmw = normRf(el.mmw, el.type); applyRf(el); };
  panel.append(h('h3', null, tx ? 'Feed horn' : 'Receiving horn'));
  const rows = h('div', { class: 'rt-rows' });
  if (tx) rows.append(param(rf.tx === 'up' ? 'Nominal power (dBm), traced at' : 'Power (dBm)', el, 'mmw.dbm'), param('Frequency (GHz)', el, 'mmw.ghz'));
  rows.append(
    selectField('Horn', Object.entries(RF_HORNS).map(([k, v]) => [k, v.name]), () => rf.kind, v => { rf.kind = v; applyRf(el); }, { wide: true }),
    param(rf.kind === 'diagonal' ? 'Aperture half-side (mm)' : 'Aperture radius (mm)', el, 'mmw.a'),
    param('Slant length (mm)', el, 'mmw.L'));
  panel.append(rows);
  panel.append(h('h3', null, tx ? 'Drive' : 'Front end'));
  const fe = h('div', { class: 'rt-rows' });
  if (tx) {
    fe.append(selectField('Carrier', Object.entries(RF_TX), () => rf.tx, v => {
      rf.tx = v;
      // its inputs change: the wires to them go
      project.fibres = (project.fibres || []).filter(F => !(F.wire && F.b[0] === el.id));
      reset();
    }, { wide: true }));
    if (rf.tx === 'up') fe.append(param('Conversion loss (dB)', el, 'mmw.cl'));
  } else {
    fe.append(selectField('Takes in', [['both', 'Both polarisations'], ['s', 's: the field out of the bench plane'], ['p', 'p: the field in the bench plane']], () => rf.pol, v => { rf.pol = v; reset(); }, { wide: true }),
      selectField('Front end', Object.entries(RF_RX), () => rf.rx, v => { rf.rx = v; reset(); }, { wide: true }));
    if (rf.rx === 'video') fe.append(param('Responsivity (V/W)', el, 'mmw.rv'), param('NEP (pW/\u221aHz)', el, 'mmw.nep'), param('Video bandwidth (MHz)', el, 'mmw.vbw'), param('Output limit (V)', el, 'vmax'));
    else fe.append(param('Local oscillator (GHz)', el, 'mmw.lo'), param('Conversion loss (dB)', el, 'mmw.cl'),
      selectField('Sidebands', [['ssb', 'SSB: image terminated cold'], ['dsb', 'DSB: both sidebands looked into']], () => rf.sideband, v => { rf.sideband = v; reset(); }, { wide: true }),
      param(rf.sideband === 'dsb' ? 'Noise temperature, DSB (K)' : 'Noise temperature, SSB (K)', el, 'mmw.trx'), param('IF bandwidth (MHz)', el, 'mmw.ifbw'), param('Looks into (K)', el, 'mmw.tant'));
  }
  panel.append(fe);
  panel.append(readoutBox('rfhorn'));
  if (!tx) rfReceiverSections(el);
  rfPatternSection(el);
  if (!tx) signalSection(el);
  panel.append(h('p', { style: 'margin-top:0.6rem' }, tx
    ? 'Launches the field across its aperture (the waveguide mode its type leaves there, on a phase front from its apex), carried as Hermite\u2013Gauss modes of the Gaussian that fits it best: the Gaussian itself, and the modes that give its sidelobes. The cross-polar field, and the sharp edge at the wall that the modes stop short of, are left out and counted. The beam then goes through the bench as any beam does.'
    + (rf.tx === 'up' ? ' As an upconverter it sends up what comes into its IF port: the carrier\u2019s power is the IF voltage squared over 50 \u03a9, less the conversion loss, and a mixer behind a receiving horn brings it down again.' : ' Under external control its power and frequency follow the electronics.')
    : 'Takes in the overlap of the field arriving on its aperture with its own mode (the field its horn would launch, sent backwards), so a wrong size, a wrong focus, an offset or a tilt each cost what they should. '
    + (rf.rx === 'mixer' ? 'The mixer puts out each carrier at its IF, |f \u2212 f\u2097\u2092|, less the conversion loss, as volts across 50 \u03a9, over the noise of its temperature and what it looks into, k(T\u2090\u2099\u209c + T\u1d63\u2093) through the IF bandwidth\u2019s single pole (a noise bandwidth of \u03c0/2 times it). A carrier in either sideband comes down at the full gain; SSB counts the noise of one sideband (T\u1d63\u2093 an SSB temperature, the image terminated cold), DSB that of both, twice it (T\u1d63\u2093 a DSB temperature).' : 'The video detector puts out its responsivity times the power, over its NEP through the video bandwidth\u2019s single pole (a noise bandwidth of \u03c0/2 times it).')));
}
/* power leaving and entering a port, mW */
export function portPower(el, p) {
  const net = netOnShow();
  if (!net) return { out: 0, inn: 0 };
  return { out: netPower(net.out.get(pkey(el.id, p)), net.keys), inn: netPower(net.inn.get(pkey(el.id, p)), net.keys) };
}
export function portRows(el) {
  const rows = [];
  portsOf(el).forEach((P0, i) => {
    if (P0.elec) return;                                   // ELEC hook: the electrical ports' wires are listed with the electronics' readout
    const F = (project.fibres || []).find(G => !G.wire && (pkey(...G.a) === pkey(el.id, i) || pkey(...G.b) === pkey(el.id, i)));
    const other = F ? (pkey(...F.a) === pkey(el.id, i) ? F.b : F.a) : null, oe = other && getEl(other[0]);
    const P = portPower(el, i);
    rows.push(['Port ' + portName(el, i), (oe ? '\u2192 ' + oe.name + (portsOf(oe).length > 1 ? ' ' + portName(oe, other[1]) : '') : 'open') +
      (P.out || P.inn ? ', out ' + fmtMw(P.out) + ', in ' + fmtMw(P.inn) : '')]);
  });
  return rows;
}
/* A fibre: its length, loss and what it carries */
export function fibreLinkPanel(F) {
  const A = getEl(F.a[0]), B = getEl(F.b[0]);
  panel.append(h('h2', null, h('span', null, 'Fibre'), h('span', { class: 'kind' }, (A ? A.name : '?') + ' \u2192 ' + (B ? B.name : '?'))));
  const id1 = 'rtf' + (setFid(fid + 1)), id2 = 'rtf' + (setFid(fid + 1)), id3 = 'rtf' + (setFid(fid + 1));
  panel.append(h('div', { class: 'rt-rows' },
    h('div', { class: 'rt-f' }, h('label', { for: id1 }, 'Length (m)'), numInput(id1, () => F.len, v => { F.len = Math.max(0, v); })),
    h('div', { class: 'rt-f' }, h('label', { for: id2 }, 'Loss (dB/km)'), numInput(id2, () => F.loss, v => { F.loss = Math.max(0, v); })),
    h('div', { class: 'rt-f wide' }, h('label', { for: id3 }, 'Dispersion (ps/(nm km))'), numInput(id3, () => F.disp, v => { F.disp = v === null ? null : v; }, { blank: null, placeholder: 'standard single-mode (SMF-28)', fmt: v => v === null || v === undefined ? '' : fmtNum(v) })),
    (() => { const id4 = 'rtf' + (setFid(fid + 1)); return h('div', { class: 'rt-f wide' }, h('label', { for: id4 }, 'Nonlinearity \u03b3 (1/(W km))'), numInput(id4, () => F.gamma, v => { F.gamma = v === null ? null : Math.max(0, v); }, { blank: null, placeholder: 'fused silica, from the mode area', fmt: v => v === null || v === undefined ? '' : fmtNum(v) })); })(),
    // wound round a radius: its bend loss (core/bend.js), by wavelength
    (() => { const id5 = 'rtf' + (setFid(fid + 1)); return h('div', { class: 'rt-f' }, h('label', { for: id5 }, 'Bend radius (mm)'), numInput(id5, () => F.bendR, v => { if (v === null || !(v > 0)) { delete F.bendR; delete F.turns; } else { F.bendR = clamp(v, 1, 1000); if (!(F.turns > 0)) F.turns = 1; } }, { blank: null, placeholder: 'straight', fmt: v => v === null || v === undefined ? '' : fmtNum(v) })); })(),
    ...(F.bendR > 0 ? [(() => { const id6 = 'rtf' + (setFid(fid + 1)); return h('div', { class: 'rt-f' }, h('label', { for: id6 }, 'Turns'), numInput(id6, () => F.turns, v => { F.turns = clamp(v || 1, 0.01, 1e5); })); })()] : [])));
  // what it does to polarisation
  const tRows = h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' }, selectField('Polarisation', [['smf', 'Kept (ideal, held still)'], ['random', 'Standard fibre as laid (random)'],
    ['pm', 'Polarisation maintaining'], ['mm', 'Multimode (scrambled)']], () => F.ftype || 'smf', v => { F.ftype = v; }, { wide: true }),
    selectField('Ends', Object.entries(CONNS).map(([k, c]) => [k, c.name]), () => F.conn || 'splice', v => { F.conn = v; }, { wide: true }));
  const fnum = (label, key, set, opts) => { const id = 'rtf' + (setFid(fid + 1)); return h('div', { class: 'rt-f' + (opts && opts.wide ? ' wide' : '') }, h('label', { for: id }, label), numInput(id, () => F[key], set)); };
  if (F.ftype === 'pm') tRows.append(fnum('Key angle (\u00b0 from s)', 'key', v => { F.key = v; }), fnum('Beat length (mm)', 'beat', v => { F.beat = Math.max(0.1, v); }),
    fnum('Extinction ratio (dB)', 'per', v => { F.per = clamp(v, 0, 60); }, { wide: true }));
  if (F.ftype === 'random' || F.ftype === 'mm') tRows.append(fnum('Seed (another lay of the fibre)', 'seed', v => { F.seed = Math.round(v); }, { wide: true }));
  panel.append(tRows);
  panel.append(h('p', { class: 'note', style: 'margin-top:0.4rem' }, {
    smf: 'Keeps the polarisation it is given, as a short fibre held still or taped down does; a polarisation controller sets it.',
    random: 'Standard single-mode fibre as it really lies: a birefringence set by its bends and twists (a beat length of about 10 m), unknown but fixed, so the state out is some other state, and it drifts as the laser tunes. Change the seed to lay it again. A Faraday mirror undoes it on the way back.',
    pm: 'Polarisation-maintaining fibre (PANDA, bow-tie): light launched along its slow or fast axis stays there, to the extinction ratio. Launched at the key angle to one of them it splits between the two, which drift apart in phase by L / L_b at 1550 nm, so the state out wanders with length and wavelength; align the key with the light to keep it.',
    mm: 'Multimode fibre: many modes, each with its own delay and polarisation; the power arrives, its polarisation does not. Use it with multimode tips; the speckle a real one makes is averaged away here.',
  }[F.ftype || 'smf']));
  const out = h('div', { class: 'rt-readout' });
  panel.append(out);
  bindSync(out, () => {
    const pa = portPower(A, F.a[1]), pb = portPower(B, F.b[1]);
    const rows = [['Delay', (+(FIBRE_NG * F.len / 0.299792458).toPrecision(4)) + ' ns (optical path ' + fmtLen(FIBRE_NG * F.len * 1000) + ')'],
      ['Loss over it', (+(F.loss * F.len / 1000).toPrecision(3)) + ' dB'],
      ...(F.bendR > 0 ? [['Bend loss', F.ftype === 'mm' ? 'not modelled for multimode fibre' : [...new Set([...((lastTrace.net && lastTrace.net.keys) || []).map(k => k.nm), 1550])].slice(0, 3).map(nm => (+fibreBendDb(F, nm).toPrecision(3)) + ' dB at ' + (+(+nm).toPrecision(5)) + ' nm').join(', ')]] : []),
      ...(pulsedFibreLaser() ? (() => { const P = pulsedFibreLaser(); return [['Dispersion at ' + (+P.wavelength.toPrecision(5)) + ' nm', (+fibreDisp(F, P.wavelength).toPrecision(3)) + ' ps/(nm km): GDD ' + fmtFs2(fibreGDD(F, P.wavelength, F.len))]]; })() : []),
      ...(() => { const S = lastTrace.net && lastTrace.net.spm && lastTrace.net.spm.get(F.id);
        return S ? [['Self-phase modulation', 'B-integral ' + (+S.B.toPrecision(3)) + ' rad (peak ' + fmtW(S.peak) + ' in, \u03b3 ' + (+fibreGamma(F, S.nm).toPrecision(3)) + ' /(W km)); the spectrum leaves ' + (+S.broad.toPrecision(3)) + ' times as wide (rms)']]
          : pulsedFibreLaser() ? [['Self-phase modulation', 'under 0.01 rad of nonlinear phase: none to speak of']] : []; })(),
      [(A ? A.name : '?') + ' \u2192 ' + (B ? B.name : '?'), fmtMw(pa.out)], [(B ? B.name : '?') + ' \u2192 ' + (A ? A.name : '?'), fmtMw(pb.out)]];
    out.replaceChildren(h('dl', null, ...rows.flatMap(([a, b]) => [h('dt', null, a), h('dd', null, b)])));
  });
  panel.append(helpLine('A strong pulse goes through by the nonlinear Schrödinger equation.', ['A pulse strong enough to pick up a nonlinear phase of more than 0.01 rad goes through by the nonlinear Schr\u00f6dinger equation (split-step Fourier, with the loss, dispersion, its slope and \u03b3): self-phase modulation broadens its spectrum, and with anomalous dispersion (standard fibre above 1.31 \u00b5m) it can compress or hold its shape as a soliton. The spectrum it leaves with goes on with it, to a fibre tip and the Pulse tab of a screen beyond. Not modelled: Raman scattering, self-steepening, and nonlinearity in free-space glass.'], 'note', 'margin-top:0.5rem'));
  panel.append(h('p', { class: 'note', style: 'margin-top:0.35rem' }, 'Index ' + FIBRE_N + ' (group ' + FIBRE_NG + '). Its length is this number, not the length drawn. Drag either end off its port to take it away, or onto another port to move it.'));
  panel.append(helpLine('Drag the fibre to shape it; double-click to add or remove a node.', ['Shaping it: drag the fibre to pull a node out of it; drag a node (square) to move it, and its handles (round) to bend the curve through it, Shift to move one handle on its own; the handle at each port sets how far the fibre runs straight out of it. Double-click the fibre to add a node, a node to remove it.'], 'note', 'margin-top:0.35rem'));
  if ((F.path && F.path.length) || F.ta != null || F.tb != null)
    panel.append(h('div', { class: 'rt-rows', style: 'margin-top:0.4rem' }, h('button', { class: 'rt-btn wide', type: 'button',
      onclick: () => { checkpoint(); F.path = []; F.ta = null; F.tb = null; changed(true); } }, 'Straighten: remove its nodes')));
  panel.append(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' }, h('button', { class: 'rt-btn danger wide', type: 'button', onclick: () => removeFibre(F) }, 'Delete fibre')));
}
/* several selected: the settings they all have, one field for each, showing the value they share (blank where
   they differ) and setting it on every one; a part locked in place keeps its place (height, facing, tip) */
const SHARED = [['z', 'Height above the table (mm)', true], ['angle', 'Facing (\u00b0)', true], ['tip', 'Tip (\u00b0)', true],
  ['diameter', 'Diameter (mm)'], ['length', 'Length (mm)'], ['wavelength', 'Wavelength (nm)'], ['power', 'Power (mW)'], ['width', 'Beam width (mm)']];
function sharedFields(list) {
  const rows = [];
  for (const [key, label, pose] of SHARED) {
    if (!list.every(e => typeof getPath(e, key) === 'number')) continue;
    if ((key === 'z' || key === 'tip') && list.some(e => ['fcomp', 'elec', 'pic', 'draw', 'link'].includes(e.type))) continue;   // a height in 3D: free-space parts only
    const id = 'multi-' + key;
    const get = () => { const v = list.map(e => getPath(e, key)); return v.every(x => Math.abs(x - v[0]) < 1e-9) ? v[0] : null; };
    const inp = numInput(id, get, v => { const no = (pose && lockedSays(list)) || list.map(e => reachRefused(e, key, v)).find(Boolean); if (no) return no; for (const e of list) if (!(pose && e.locked)) setParam(e, key, v); },
      { commit: true, fmt: v => v === null ? '' : fmtNum(v), placeholder: 'mixed', turn: pose && key !== 'z', limit: key === 'wavelength' ? wavelengthLimit : null });
    rows.push(h('div', { class: 'rt-f' }, h('div', { class: 'rt-lab' }, h('label', { for: id }, label)), inp));
  }
  return rows.length ? h('div', { class: 'rt-rows' }, ...rows) : null;
}
/* ---------- Colours: a part's own line and fill colour on the bench and in exported pictures ----------
   One row for each, for one part or for several picked together: the colour, and Default, which takes it away so the
   part is drawn as the tool draws it (state/elements.js keeps lineColour and fillColour only when set; how they are
   drawn: render.js tinted). */
const PART_COLOURS = [['lineColour', 'Line colour', 'Every line of the part, and the words in its body, in this colour. Its name, its ports and the outline of a selected part stay as they are.', '#000000'],
  ['fillColour', 'Fill colour', 'The part’s body in this colour, as see-through as it is drawn now: glass stays clear.', '#ffffff']];
export function coloursRows(list, only) {
  const rows = h('div', { class: 'rt-rows rt-partcols' });
  for (const [key, label, title0, blank] of PART_COLOURS) {
    if (only && !only.includes(key)) continue;
    const title = only ? 'This fibre or wire drawn in this colour, on the bench and in exports. The light in a fibre keeps its own.' : title0;
    const id = 'rtf' + setFid(fid + 1), same = () => list.every(e => (e[key] || '') === (list[0][key] || '')), cur = () => (same() ? list[0][key] || '' : null);
    const col = h('input', { id, type: 'color', title, 'data-colour': key });
    const state = h('span', { class: 'rt-colstate' });
    const def = h('button', { class: 'rt-btn', type: 'button', 'data-default': key, title: 'Back to the colour the tool draws it in',
      onclick: () => { checkpoint(); for (const e of list) delete e[key]; changed(false); } }, 'Default');
    col.addEventListener('input', () => { beginEdit(col); for (const e of list) e[key] = col.value; changed(false); });
    col.addEventListener('change', endEdit);
    bindSync(col, () => { const v = cur(); if (document.activeElement !== col || v) col.value = v || blank; });
    // (apart from the box's own colour: a box in focus is not synced, and this one is in focus as its colour is chosen)
    bindSync(state, () => {
      const v = cur();
      col.classList.toggle('unset', !v);
      setProp(col, 'title', title + (v ? ' Now ' + v + '.' : ''));
      sayText(state, v === null ? 'mixed' : v ? '' : 'default');
      setProp(def, 'disabled', v === '');
    });
    rows.append(h('div', { class: 'rt-f rt-partcol' }, h('label', { for: id }, label), h('span', { class: 'rt-colpick' }, col, state, def)));
  }
  return rows;
}
/* several selected: what can be done to them together */
export function groupPanel(list) {
  panel.append(h('h2', null, h('span', null, list.length + ' elements'), h('span', { class: 'kind' }, 'selected')));
  const ul = h('ul', { class: 'rt-list' });
  for (const e of list) ul.append(h('li', null, h('button', { onclick: () => selectEl(e) }, e.name + (e.locked ? ' \u2022 locked' : ''), h('span', { class: 't' }, typeLabel(e)))));
  panel.append(ul);
  const B = (label, fn, title) => h('button', { class: 'rt-btn', type: 'button', title: title || '', onclick: fn }, label);
  panel.append(h('h3', null, 'Arrange'));
  panel.append(h('div', { class: 'rt-inline', style: 'display:flex;flex-wrap:wrap;gap:0.35rem' },
    B('Align on a vertical line', () => alignEls(list, 'x')), B('Align on a horizontal line', () => alignEls(list, 'y')),
    B('Space evenly across', () => alignEls(list, 'dx')), B('Space evenly up', () => alignEls(list, 'dy')),
    B('Rotate 90\u00b0 \u21ba', () => rotateEls(list, 90)), B('Rotate 90\u00b0 \u21bb', () => rotateEls(list, -90))));
  // moved and turned together by numbers, as one body (about their middle), with whatever is mated to them
  panel.append(h('h3', null, 'Move and turn them together'), groupMovePanel(list));
  const shared = sharedFields(list);
  if (shared) panel.append(h('h3', null, 'Set them all'), shared);
  { const cl = list.filter(e => e.type !== 'draw'); if (cl.length) panel.append(h('h3', null, 'Colours'), coloursRows(cl)); }
  // a group can turn about one of its parts (a lighthouse's ring, a polygon scanner): its Spin turns the rest about it,
  // and plays as a sweep like any setting
  if (list.length > 1 && list.every(e => e.group && e.group === list[0].group)) {
    const piv = list.find(e => e.pivot);
    panel.append(h('h3', null, 'Turn the group'));
    const rows = h('div', { class: 'rt-rows' }, selectField('Turns about', [['', 'Nothing (it does not turn)'], ...list.map(e => [e.id, e.name])], () => (piv ? piv.id : ''), v => {
      for (const e of list) { delete e.pivot; delete e.spin; delete e.spun; }
      const p = list.find(e => e.id === v);
      if (p) { p.pivot = true; p.spin = 0; p.spun = 0; }
      renderPanel();
    }, { wide: true }));
    if (piv) rows.append(param('Spin (\u00b0)', piv, 'spin'));
    panel.append(rows);
    if (piv) panel.append(helpLine('Spin turns the rest of the group about ' + piv.name + '; play it with its sweep.', ['Spin turns every other part of the group about ' + piv.name + '\u2019s centre, their angles with them, by the change in Spin. Give it a sweep (\u223f) from 0 to 360 and play it to spin the group, as a lighthouse\u2019s lenses or a polygon scanner\u2019s faces turn.'], 'note', 'margin-top:0.35rem'));
  }
  panel.append(h('h3', null, 'Selection'));
  const locked = list.every(e => e.locked);
  panel.append(h('div', { class: 'rt-inline', style: 'display:flex;flex-wrap:wrap;gap:0.35rem' },
    B('Duplicate', duplicateSel, 'Ctrl+D'), B(locked ? 'Unlock' : 'Lock in place', () => setLocked(list, !locked)), B('Zoom to them', zoomToSelection, 'Z'),
    list.every(e => e.group && e.group === list[0].group) ? B('Ungroup', () => ungroupEls(list), 'Ctrl+Shift+G') : B('Group', () => groupEls(list), 'Ctrl+G: picked and moved as one'),

    h('button', { class: 'rt-btn danger', type: 'button', onclick: () => removeEls(list) }, 'Delete')));
  // lenses and stops on one axis: one assembly, to design as one
  const mk = makeAssemblyRow(list);
  if (mk) { panel.append(h('h3', null, 'Optics designer')); panel.append(h('div', { class: 'rt-inline', style: 'display:flex;flex-wrap:wrap;gap:0.35rem' }, mk)); }
  if (project.benches.length > 1) panel.append(h('div', { class: 'rt-rows', style: 'margin-top:0.5rem' },
    selectField('Move to tab', [['', 'Choose a tab\u2026'], ...project.benches.map(b => [b.id, b.name])], () => '', v => { if (v) moveToTab(list, v); }, { wide: true })));
  panel.append(helpLine('Drag any of them to move them all; right-click for more.', ['Drag any of them to move them all; the arrow keys nudge them. Shift- or Ctrl-click an element to add it or take it out; drag across empty bench (or empty space in 3D) to pick a boxful (Shift to add to these). Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste, between tabs and projects too; right-click for the rest. Locked elements stay where they are.'], 'note', 'margin-top:0.6rem'));
}
/* A part that is one of a pair across tabs (a link plane, a fibre feedthrough, an electrical one), in its panel: what it is
   joined to with a button to go there, or, with no partner yet, a button for each other tab to make one there.
   partnerOf() its partner or null, textOf(P) what the note says, fields() what the partner made is (its type, name and
   whatever it takes from this one) */
export function partnerSection(el, partnerOf, textOf, fields) {
  const st = h('p', { class: 'note', style: 'margin-top:0.5rem' }), acts = h('div', { class: 'rt-rows', style: 'margin-top:0.4rem' });
  panel.append(st, acts);
  let sig = null;
  bindSync(st, () => {
    const P = partnerOf();
    sayText(st, textOf(P));
    const s2 = (P ? P.id : '') + '|' + project.benches.map(b => b.id + b.name).join();
    if (s2 === sig) return;
    sig = s2; acts.replaceChildren();
    if (P) acts.append(h('button', { class: 'rt-btn wide', type: 'button', onclick: () => selectEl(P) }, 'Go to ' + P.name + ' on ' + benchName(P.bench)));
    else {
      for (const b of project.benches) if (b.id !== el.bench) acts.append(h('button', { class: 'rt-btn wide', type: 'button', onclick: () => makePartner(el, b.id, fields()) }, 'Make its partner on ' + b.name));
      acts.append(h('button', { class: 'rt-btn wide', type: 'button', onclick: () => makePartner(el, null, fields()) }, 'Make its partner on a new tab'));
    }
  });
}
/* the partner made: the same pair, in the middle of that tab's view (a new tab, with none given) */
export function makePartner(el, benchId, fields) {
  if (!benchId) { addBench(); benchId = project.tab; }
  checkpoint();
  const b = project.benches.find(b2 => b2.id === benchId);
  const c = normElement(Object.assign({ x: snapVal(b.view.cx), y: snapVal(b.view.cy), pair: el.pair, bench: benchId }, fields));
  project.elements.push(c);
  selectEl(c);
  changed(true);
}
/* a partner for a link plane: same pair, same orientation */
export const linkPartnerFields = el => ({ type: 'link', name: nextName('Link plane'), angle: el.angle, length: el.length });
export function makeLinkPartner(el, benchId) { makePartner(el, benchId, linkPartnerFields(el)); }
export function drawNlcTuning(cv, el, hits) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 150;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
  const H = hits.reduce((a, b) => !a || b.P > a.P ? b : a, null);
  if (!H) return;
  // the period held where it is now, the temperature scanned across the acceptance
  const fixed = Object.assign({}, el, { period: H.r.period });
  const span = Math.max(2, Math.min(60, 40 / el.nlLen)), T0 = el.temp - span, T1 = el.temp + span, N = 161, xs = [], ys = [];
  for (let i = 0; i < N; i++) { const T = T0 + (T1 - T0) * i / (N - 1); xs.push(T); ys.push(nlcConvert(Object.assign(fixed, { temp: T }), H.P, H.nm, H.q, H.n, H.cth).P2 * 1e3); }
  plotCsv(cv, el.name + ' temperature tuning', ['temperature_C', 'harmonic_mW'], () => xs.map((x, i) => [x, ys[i]]));
  const top = Math.max(...ys) || 1, yr = [0, top * 1.05];
  const A = plotArea(g, w, hgt, yr, { kind: 'plain', title: 'harmonic, mW' });
  const X = v => A.l + (v - T0) / (T1 - T0) * A.w, Y = v => A.t + A.h - v / yr[1] * A.h;
  g.save(); g.beginPath(); g.rect(A.l, A.t - 2, A.w, A.h + 4); g.clip();
  g.strokeStyle = getCss('--jek-cyan'); g.lineWidth = 1.4; g.beginPath(); ys.forEach((v, i) => i ? g.lineTo(X(xs[i]), Y(v)) : g.moveTo(X(xs[i]), Y(v))); g.stroke();
  g.strokeStyle = getCss('--jek-orange'); g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(el.temp), A.t); g.lineTo(X(el.temp), A.t + A.h); g.stroke(); g.setLineDash([]);
  g.restore();
  drawAxes(g, A, [T0, T1], yr, { kind: 'plain', title: 'crystal temperature, °C' }, { kind: 'plain', title: 'harmonic, mW' });
}
/* the cell's lines and the beams through it, relative to the strongest isotope's line centre */
export function cellInfo(el) {
  const lines = atomLines(el.atom, el.line), iso0 = ATOMS[el.atom].iso.slice().sort((a, b) => b[1] - a[1])[0][0];
  const nu0 = ATOM_ISO[iso0][el.line].nu, T = el.temp + 273.15;
  const beams = ((lastTrace.cells || []).filter(c => c.id === el.id));
  const dop = a => 2 * Math.sqrt(Math.LN2) * a.nu / C_SI * Math.sqrt(2 * KB * T / a.m);
  return { lines, nu0, beams, n: cellDensity(el), doppler: dop(lines[0]), natural: lines[0].A / (2 * Math.PI), Isat: lines[0].Isat0 || lines[0].Isat };
}
const CELL_ALONE = new Map();
export function drawCellSpectrum(cv, el, span) {
  const dpr = window.devicePixelRatio || 1, w = cv.clientWidth || 280, hgt = 170;
  cv.width = Math.round(w * dpr); cv.height = Math.round(hgt * dpr); cv.style.height = hgt + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hgt);
  const C = cellInfo(el);
  // the probe: the weakest beam through it; the rest scan with it, the ones going the other way as pumps
  const probe = C.beams.length ? C.beams.reduce((a, b) => b.I < a.I ? b : a) : null;
  const pumps = probe ? C.beams.filter(b => b !== probe) : [];
  // the probe, on its axis, with every beam scanning with it by the same shift
  const scanned = d => {
    const sh = r => Object.assign({}, r, { nu: r.nu + d });
    const plan = cellPlan(el, probe.nu + d, probe.dir, sh(probe), pumps.map(r => Object.assign(sh(r), { prof: cellProfile(el, sh(r)) })));
    return evalPlan(plan, probe.ly, 0).amp ** 2;
  };
  const nus = C.lines.map(a => a.nu - C.nu0);
  let lo = Math.min(...nus) - 2 * C.doppler, hi = Math.max(...nus) + 2 * C.doppler;
  const at = probe ? probe.nu - C.nu0 : null;
  if (span === 'laser' && at !== null) { lo = at - 600e6; hi = at + 600e6; }
  const hands = el.bField !== 0;
  if (hands) { const zs = el.bField ? 3 * MU_B * 1e6 * Math.abs(el.bField) : 0; lo -= zs; hi += zs; }
  const N = span === 'laser' ? 2400 : hands ? 3000 : 6000, sat = [];
  // (the cell alone, no beam in it: kept while the cell and the span are what they were, as a sweep of the laser leaves them)
  const alone = [el.atom, el.line, el.temp, el.cellLen, el.bField, C.n, C.nu0, lo, hi, N].join('|'), kept = CELL_ALONE.get(alone), { xs, lin, sp, sm } = kept || { xs: [], lin: [], sp: [], sm: [] };
  for (let i = 0; i < N; i++) {
    const d = lo + (hi - lo) * i / (N - 1), shift = probe ? d - at : 0;
    if (!kept) xs.push(d / 1e9);
    if (kept) { /* as it was */ }
    else if (hands) { sp.push(cellResponse(el, C.nu0 + d, null, 1).amp ** 2); sm.push(cellResponse(el, C.nu0 + d, null, -1).amp ** 2); lin.push(0.5 * (sp[i] + sm[i])); }
    else lin.push(cellResponse(el, C.nu0 + d, null).amp ** 2);
    if (pumps.length && !hands) sat.push(scanned(shift));
  }
  if (!kept) { CELL_ALONE.set(alone, { xs, lin, sp, sm }); if (CELL_ALONE.size > 8) CELL_ALONE.delete(CELL_ALONE.keys().next().value); }
  if (hands) plotCsv(cv, el.name + ' transmission', ['detuning_GHz', 'mean', 'sigma_plus', 'sigma_minus'], () => xs.map((x, i) => [x, lin[i], sp[i], sm[i]]));
  else plotCsv(cv, el.name + ' transmission', sat.length ? ['detuning_GHz', 'transmission', 'with_pumps'] : ['detuning_GHz', 'transmission'],
    () => xs.map((x, i) => sat.length ? [x, lin[i], sat[i]] : [x, lin[i]]));
  const yr = [Math.min(0, ...lin, ...(sat.length ? sat : [1])), 1.02];
  const A = plotArea(g, w, hgt, yr, { kind: 'plain', title: 'transmission' });
  const X = v => A.l + (v - lo / 1e9) / ((hi - lo) / 1e9) * A.w, Y = v => A.t + A.h - (v - yr[0]) / (yr[1] - yr[0]) * A.h;
  g.save(); g.beginPath(); g.rect(A.l, A.t - 2, A.w, A.h + 4); g.clip();
  const line = (ys, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); ys.forEach((v, i) => i ? g.lineTo(X(xs[i]), Y(v)) : g.moveTo(X(xs[i]), Y(v))); g.stroke(); };
  if (hands) { line(sp, getCss('--jek-cyan'), 1.3); line(sm, getCss('--jek-orange'), 1.3); }
  else {
    line(lin, sat.length ? 'rgba(160,170,178,0.9)' : getCss('--jek-cyan'), sat.length ? 1 : 1.5);
    if (sat.length) line(sat, getCss('--jek-cyan'), 1.4);
  }
  // where the laser is now
  if (at !== null) { g.strokeStyle = getCss('--jek-orange'); g.lineWidth = 1.2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(at / 1e9), A.t); g.lineTo(X(at / 1e9), A.t + A.h); g.stroke(); g.setLineDash([]); }
  g.restore();
  drawAxes(g, A, [lo / 1e9, hi / 1e9], yr, { kind: 'plain', title: 'GHz from the ' + ATOMS[el.atom].iso.slice().sort((a, b) => b[1] - a[1])[0][0].replace(/(\d+)/, '-$1') + ' ' + el.line + ' centre' }, { kind: 'plain', title: 'transmission' });
}

