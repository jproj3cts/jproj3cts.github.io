/* ==========================================================================
   JEKray without the page: the same engine the bench runs, in Node.
   import { openBench } from './headless.mjs' (or from a bench file: openFile), then trace it, read its screens,
   detectors and antennas, set a part's parameter and trace again, or sweep one and get a table. Nothing here
   draws; everything is the number the panel would show. The docs: /jek/docs/jekray/scripting/.
   ========================================================================== */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { workerShim } from '../shared/worker/shim.js';

let ENGINE = null;
// JEKray's version, as the page has it (ui/news.js, which needs a page to load: read from its text)
const appVersion = () => (fs.readFileSync(new URL('./src/ui/news.js', import.meta.url), 'utf8').match(/APP_VERSION = '([^']+)'/) || [0, ''])[1];
/* the engine, loaded once: the page's stand-ins first (the modules reach for the page as they load), then the modules */
export async function engine() {
  if (ENGINE) return ENGINE;
  globalThis.self = globalThis;
  if (!globalThis.location) globalThis.location = { hostname: '', hash: '', search: '', href: '' };
  workerShim();
  const [ST, EL, TRACE, SS, FF, ANT, DET, CAV, PRM, LD, RF, RS, HORN, LA, ASM, ZMX, LO, LE, SPEC, GEO] = await Promise.all([
    import('./src/state/project.js'), import('./src/state/elements.js'), import('./src/engines/trace.js'), import('./src/engines/screen-stats.js'),
    import('./src/engines/fibre-face.js'), import('./src/engines/antenna-field.js'), import('./src/engines/detector.js'), import('./src/engines/cavity.js'),
    import('./src/state/params.js'), import('./src/engines/lens-design.js'), import('./src/engines/rf-design.js'), import('./src/engines/rf-sweep.js'), import('./src/core/horns.js'),
    import('./src/engines/lens-analysis.js'), import('./src/core/assembly.js'), import('./src/io/zmx-export.js'), import('./src/engines/lens-opt.js'), import('./src/engines/lens-engine.js'), import('./src/engines/spectrometer.js'), import('./src/core/geometry.js')]);
  const [DX, DF, CCDE] = await Promise.all([import('./src/engines/data-export.js'), import('../shared/core/datafiles.js'), import('./src/engines/ccd.js')]);
  const ACC = await import('./src/state/accuracy.js');
  ENGINE = { ST, EL, TRACE, SS, FF, ANT, DET, CAV, PRM, LD, RF, RS, HORN, LA, ASM, ZMX, LO, LE, SPEC, GEO, DX, DF, CCDE, ACC };
  return ENGINE;
}
const round = (v, p = 6) => (typeof v === 'number' && isFinite(v) ? +v.toPrecision(p) : v);
const plain = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? round(v) : v instanceof Float64Array || v instanceof Float32Array ? Array.from(v, x => round(x)) : v)));

/* a bench, opened from its data (the object a .jekray file holds); one bench is open at a time */
export async function openBench(data) {
  const E = await engine();
  E.EL.loadProject(JSON.parse(JSON.stringify(data)));
  let traced = false;
  const byName = name => { const el = E.ST.allParts().find(e => e.name === name || e.id === name); if (!el) throw new Error('No part called ' + JSON.stringify(name)); return el; };
  const asmByName = name => { const A = E.ST.project.assemblies || [], a = name ? A.find(x => x.name === name || x.id === name) : A.find(x => x.kind === 'rf') || A[0]; if (!a) throw new Error(name ? 'No assembly called ' + JSON.stringify(name) : 'No assembly on this bench'); return a; };
  const ensure = () => { if (!traced) B.trace(); };
  const B = {
    /* trace the bench: the rays and beams, what was dropped or absorbed */
    trace() {
      E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); traced = true;
      const T = E.TRACE.lastTrace;
      return plain({ rays: T.rays.length, rayPower: T.rays.reduce((a, r) => a + r.w, 0), beams: T.beams.length, dropped: T.dropped, absorbed: T.absorbed, truncated: !!T.truncated });
    },
    /* the parts: name, type and place */
    elements() { return E.ST.project.elements.map(e => ({ name: e.name, type: e.type, x: e.x, y: e.y, angle: e.angle })); },
    element(name) { return plain(byName(name)); },
    /* the bench's accuracy, 'draft', 'normal' or 'fine': read, or set (the parts' counts that follow it with it) */
    accuracy(level) { if (level !== undefined) { E.ACC.setAccuracy(level); traced = false; } return E.ACC.accuracy(); },
    /* a part suppressed (on, the default) or unsuppressed: out of the bench and every engine, its fibres waiting, until unsuppressed */
    suppress(name, on = true) { E.ST.setSuppressed([byName(name)], !!on); traced = false; return this; },
    /* a parameter by its path (as the panels and sweeps name it: "x", "surfaces.0.R", "mmw.ghz"); setting one traces again */
    get(name, path) { return E.PRM.getPath(byName(name), path); },
    set(name, path, v) { const no = E.GEO.reachRefused(byName(name), path, v); if (no) throw new Error(name + ': ' + no); E.PRM.setParam(byName(name), path, v); traced = false; return this; },
    /* a screen's spot: count, centroid, rms, full width and the rest */
    screen(name) { ensure(); return plain(E.SS.screenStats(byName(name))); },
    /* the light a Particle part scatters: the model, cross-sections (m²), powers (W), the pattern and the far field */
    async scatter(name, opts) { ensure(); const el = byName(name); if (el.type === 'screen') throw new Error(el.name + ' is a screen: a particle is a Particle part of its own now (a file whose screen held one opens with it on a part called "' + el.name + ' particle")'); const SC = await import('./src/engines/scatter.js'), S = SC.scatterNow(el, opts); return S ? Object.assign(SC.scatterPlain(S), S.flags && S.flags.includes('cavity') ? { warning: SC.CAVITY_WARNING } : null) : null; },
    /* where a Particle part's scattered light goes on the bench: a row for each part that catches some, and what none does */
    scattered(name) {
      ensure(); const el = byName(name), R = E.TRACE.lastTrace.scat && E.TRACE.lastTrace.scat.parts[el.id];
      return R ? plain({ state: R.state, Psca: R.Psca, rows: R.rows.map(r => ({ name: r.name, share: r.share, P: r.P, followed: r.followed, halfDeg: r.halfDeg })), lost: R.lost, lostShare: R.lostShare }) : null;
    },
    /* a photodetector's or receiving horn's reading */
    detector(name) { ensure(); const el = byName(name), r = E.FF.detectorReading(el); return plain({ mw: r.mw, X: r.X, Y: r.Y, scattered: r.scat ? { mw: r.scat.mw, interference: r.scat.cross } : null, V: r.V, snr: r.snr, ifMw: r.ifMw, mds: r.mds, field: r.field }); },
    /* a spectrometer's reading: the peak and its width (nm), the resolution, the power through its entrance (mW) and its share, counts, SNR */
    spectrometer(name) { ensure(); const r = E.SPEC.specReading(byName(name)); return plain({ peak: r.peak, fwhm: r.fwhm, resolution: r.R, mw: r.mw, share: r.share, counts: r.counts, saturated: r.sat, snr: r.snr, lines: r.lines.map(L => ({ nm: L.nm, mw: L.mw })) }); },
    /* a CCD sensor's exposure: its figures, and with { frame: true } its counts and electrons, row by row from the top */
    ccd(name, opts) {
      ensure(); const el = byName(name); if (!el || el.type !== 'ccd') return null; const r = E.CCDE.ccdWhole(el);
      return plain({ nx: r.nx, ny: r.ny, mw: r.mW, max: r.max, last: r.last, mean: r.mean, gain: r.gain, peak: Math.min(r.S.well, r.peak), peakAt: r.peakAt, snr: r.snr, full: r.full, top: r.top,
        ...(opts && opts.frame ? { counts: Array.from(r.counts), electrons: Array.from(r.e) } : {}) });
    },
    /* an RF lens, disc or mirror on its axis as an antenna, from the bench's diffracted field */
    antenna(name) { ensure(); const A = E.ANT.antennaNow(byName(name), 'ant'); return A && plain({ Gdbi: A.Gdbi, Ddbi: A.Ddbi, hpbw: A.hpbw, hpbwY: A.hpbwY, lobe: A.lobe, eta: A.eta, hornDbi: A.hornDbi, focus: A.focus, farField: A.farField, beam: A.beam, feed: A.feed }); },
    /* a lens's paraxial focal lengths at a wavelength (nm; the bench's first source's when left out) */
    paraxial(name, nm) { const el = byName(name); return plain(E.TRACE.paraxial(el, nm || (E.EL.benchNms()[0] || 587.6))); },
    /* a receiving horn against frequency, and its link budget (RF) */
    rfSweep(name) { ensure(); return plain(E.RS.rfSweep(byName(name))); },
    linkBudget(name) { ensure(); return plain(E.RS.linkBudget(byName(name))); },
    /* ---------- data, as File › Export data gives it (the plots are the page's: not here) ---------- */
    /* the kinds' items (readouts, screens, beams, sweeps, bench): tables of columns with their units, arrays, values */
    data(kinds) { ensure(); return E.DX.gatherData(kinds || ['readouts', 'screens', 'beams', 'sweeps', 'bench']).items; },
    /* the kinds as one file's bytes, in a format: 'csv' (a zip), 'json', 'xlsx', 'npz' or 'mat'; or, given items (or rows,
       arrays, an object of named ones) in place of the kinds, those */
    async exportData(kinds, fmt = 'csv', meta = {}) {
      ensure();
      const G = Array.isArray(kinds) && kinds.every(k => typeof k === 'string') ? E.DX.gatherData(kinds) : { items: E.DF.dfItemsOf(kinds, 'data'), parts: new Set() };
      const set = { meta: Object.assign({ title: 'JEKray data', bench: E.ST.project.name, lightModel: E.EL.LIGHT_NAMES[E.EL.lightMode()], version: appVersion(), created: new Date().toISOString(), source: 'JEKray headless (Node)', parts: E.DX.partsMeta(G.parts) }, meta), items: G.items };
      return (await E.DF.dfWrite(set, fmt)).bytes;
    },
    /* ---------- the lens designer: an assembly's prescription and analyses ---------- */
    /* the assemblies on the bench: name, kind (lens or rf) and their parts */
    assemblies() { return (E.ST.project.assemblies || []).map(a => ({ name: a.name, kind: a.kind === 'rf' ? 'rf' : 'lens', parts: E.ASM.asmMembers(a).map(e => e.name) })); },
    /* its prescription as the designer reads it: surfaces (R, k, aspheric terms, semi-aperture), gaps, materials, the stop */
    prescription(asmName) { const P = E.LD.designPrescription(asmByName(asmName)); return plain({ surfaces: P.surfaces, gaps: P.gaps, materials: P.materials, stopIndex: P.stopIndex, image: P.image }); },
    /* first order: focal lengths, the entrance pupil, the working F-number and NA, at the primary wavelength (or nm) */
    lens(asmName, nm) {
      const asm = asmByName(asmName), P = E.LD.designPrescription(asm), A = E.LA.anaSystems(asm, P), w = nm || A.nm0;
      // (a design with mirrors in it, a telescope's, is followed along the light's own path: the bench's probe rays down its middle meet its secondary)
      const px = P.folded ? E.LE.lensSystem(P, w, {}).par : E.ASM.asmParaxial(P, w, E.TRACE.paraxial);
      return plain({ nm: w, efl: px.efl, bfl: px.bfl, epd: A.epd, fNumber: A.fw, na: A.na, finite: A.finite, fields: A.c.fields.map(f => f.deg), waves: A.c.waves.map(x => x.nm) });
    },
    /* the spot at a field angle (degrees; an object height for a finite object): rms and largest radius, the Airy radius */
    spot(asmName, deg, n) { const asm = asmByName(asmName), A = E.LA.anaSystems(asm, E.LD.designPrescription(asm)), S = E.LA.spotDiagram(A, deg || 0, n); return plain({ deg: S.deg, rms: S.rms, geo: S.geo, airy: S.airy, centroid: S.centroid, rays: S.rays, lost: S.waves.reduce((a, w) => a + w.lost, 0) }); },
    /* the wavefront at a field angle, at the primary wavelength (or wave index wi): rms and peak-to-valley in waves, the first Zernike terms */
    wavefront(asmName, deg, wi) { const asm = asmByName(asmName), A = E.LA.anaSystems(asm, E.LD.designPrescription(asm)), W = E.LA.wavefrontMap(A, deg || 0, wi); return plain({ deg: W.deg, nm: W.nm, rms: W.rms, pv: W.pv, zernike: W.coef }); },
    /* the diffraction MTF at a field angle: tangential and sagittal at the frequencies given (cycles/mm), and the cutoff */
    mtf(asmName, deg, freqs) {
      const asm = asmByName(asmName), A = E.LA.anaSystems(asm, E.LD.designPrescription(asm)), M = E.LA.mtfAnalysis(A, deg || 0);
      const at = nu => { const i = M.freqs.findIndex(f => f >= nu); if (i < 0) return [0, 0]; if (i === 0) return [M.tan[0], M.sag[0]]; const f = (nu - M.freqs[i - 1]) / (M.freqs[i] - M.freqs[i - 1]); return [M.tan[i - 1] + f * (M.tan[i] - M.tan[i - 1]), M.sag[i - 1] + f * (M.sag[i] - M.sag[i - 1])]; };
      const fs = freqs && freqs.length ? freqs : [10, 20, 50, 100].filter(v => v < M.cutoff);
      return plain({ deg: M.deg, cutoff: M.cutoff, at: fs.map(nu => { const [t, s] = at(nu); return { nu, tan: t, sag: s }; }) });
    },
    /* field curvature (tangential and sagittal focus shift, mm) and distortion (%) across the field */
    fieldCurves(asmName) { const asm = asmByName(asmName); return plain(E.LA.fieldCurves(E.LA.anaSystems(asm, E.LD.designPrescription(asm)))); },
    /* relative illumination across the field, and the vignetting */
    relIllum(asmName) { const asm = asmByName(asmName); return plain(E.LA.relIllum(E.LA.anaSystems(asm, E.LD.designPrescription(asm)))); },
    /* the designer's merit function, as its optimiser scores the design */
    merit(asmName) { const asm = asmByName(asmName); return plain(E.LO.meritReport(E.LO.optProblem(asm, E.LD.designPrescription(asm))).merit); },
    /* parts (or an assembly's) as a lens file: the text, and any warnings */
    zmx(names, nms) { const els = (Array.isArray(names) ? names : [names]).map(byName), out = E.ZMX.zmxExport(els, nms); return { name: out.name, text: out.text, warnings: [...out.warnings] }; },
    /* the Gaussian beams arriving at a part's face: each one's q, direction and power (the bench's beam view) */
    arrivals(name) { ensure(); return plain(E.FF.faceArrivals(byName(name)).map(A => ({ qx: A.qx, qy: A.qy, u0: A.u0, ldx: A.ldx, ldy: A.ldy, opl: A.opl, J: A.J }))); },
    /* the RF designer's figures for an RF assembly at a frequency (GHz; its design frequency when left out) */
    rf(asmName, ghz) {
      const asm = asmByName(asmName), P = E.LD.designPrescription(asm); E.RF.rfSyncCond(asm, P);
      const t = E.RF.rfTrace(asm, P, ghz || asm.rf.ghz);
      return plain({ ghz: t.ghz, gain: t.gain, eff: t.eff, apEff: t.apEff, refl: t.refl, absorb: t.absorb, spill: t.spill, phaseEff: t.phaseEff, sigma: t.sigma, shadow: t.shadow, coupling: t.coupling, waist: t.waist, theta: t.theta, D: t.D });
    },
    rfBand(asmName) { const asm = asmByName(asmName), P = E.LD.designPrescription(asm); E.RF.rfSyncCond(asm, P); const b = E.RF.rfBand(asm, P); return plain({ lo: { ghz: b.lo.ghz, gain: b.lo.gain, eff: b.lo.eff }, mid: { ghz: b.mid.ghz, gain: b.mid.gain, eff: b.mid.eff }, hi: { ghz: b.hi.ghz, gain: b.hi.gain, eff: b.hi.eff } }); },
    /* the cavities the trace finds: surfaces, FSR, finesse */
    cavities() { ensure(); return plain(E.CAV.findCavities().map(c => ({ surfaces: c.surfaces.length, fsr: c.fsr, finesse: c.finesse }))); },
    /* a sweep: the part's parameter set to each value, the bench traced, read(bench) recorded; the parameter is put back after */
    sweep(name, path, values, read) {
      const el = byName(name), was = E.PRM.getPath(el, path), rows = [];
      try { for (const v of values) { this.set(name, path, v); rows.push({ value: v, ...read(this) }); } }
      finally { E.PRM.setParam(el, path, was); traced = false; }
      return rows;
    },
    /* a STEP file's solids onto the bench as STL objects (its bytes, or its path), read by OpenCascade (the vendored
       occt-import-js) as the page reads one: o.as 'parts' (one object each, grouped; the default) or 'one' */
    async step(src, name, x, y, o) {
      const bytes = typeof src === 'string' ? new Uint8Array(fs.readFileSync(src)) : new Uint8Array(src), file = name || (typeof src === 'string' ? src.split(/[\\/]/).pop() : 'model.step');
      const [occt, SC, SI] = await Promise.all([occtReader(), import('../shared/core/step.js'), import('./src/io/step.js')]);
      const res = await SC.stepRead(bytes, file, p => occt.ReadStepFile(bytes, p));
      const els = SI.stepElements(res, file, x || 0, y || 0, (o && o.as) === 'one' ? 'one' : 'parts');
      E.ST.project.elements.push(...els); traced = false;
      return { names: els.map(e => e.name), bodies: res.bodies.length, tris: res.tris, units: res.units, declared: res.declared, pass: res.pass, ms: res.ms };
    },
    /* the bench as a .jekray object */
    serialize() { return JSON.parse(JSON.stringify(Object.assign({}, E.ST.project, { elements: E.ST.allParts(), fibres: E.ST.allFibres(), suppressed: undefined, parked: undefined }))); },
  };
  return B;
}
/* OpenCascade's STEP reader (occt-import-js, vendored beside the site's other libraries), loaded once */
let OCCT = null;
export function occtReader() {
  if (!OCCT) OCCT = createRequire(import.meta.url)('../../assets/vendor/occt-import-js/0.0.23/occt-import-js.js')();
  return OCCT;
}
/* a bench from a .jekray file */
export async function openFile(path) { return openBench(JSON.parse(fs.readFileSync(path, 'utf8'))); }
/* a:b:n (n values from a to b), or a comma-separated list */
export function parseValues(s) {
  if (/^[^,]+:[^,]+:\d+$/.test(s)) { const [a, b, n] = s.split(':').map(Number); return Array.from({ length: n }, (_, i) => (n > 1 ? a + (b - a) * i / (n - 1) : a)); }
  return s.split(',').map(Number);
}
