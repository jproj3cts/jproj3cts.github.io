/* The Particle part and its scattered light on the bench (parts/particle.js, engines/scatter-light.js, the faces'
   reading of it in engines/fibre-face.js): the power sent into a cone against the far field's own integral, the field a
   cone has at a face against the exact Mie field (amplitude, phase, polarisation; in the bench plane and out of it), its
   coherence with the laser that drives the particle, the energy a detector reads with a particle in the beam (the
   optical theorem), a split detector's position signal, the power a lens collects, and that a screen's particle and a
   bench with no particle read as they did. The tolerances were written down before the first run (the report has them)
   and are the numbers below. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openBench, engine } from '../../headless.mjs';
const E = await engine();
const { mieCoeffs, mieQ } = await import('../../src/core/mie.js');
const { Z0_OHM, coneGrid, mieFarExact } = await import('../../src/core/scatter.js');
const SC = await import('../../src/engines/scatter.js');
const SL = await import('../../src/engines/scatter-light.js');
const FF = await import('../../src/engines/fibre-face.js');
const TR = await import('../../src/engines/trace.js');
const { getEl } = await import('../../src/state/elements.js');
const { refIndex } = await import('../../src/core/glass.js');

const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
// SHOW=1 prints how close each figure came
const say = (...a) => { if (process.env.SHOW) console.log('#', ...a); };
const near = (a, b, tol, msg) => assert.ok(rel(a, b) <= tol, (msg || '') + ': ' + a + ' against ' + b + ' (' + rel(a, b).toExponential(2) + ', allowed ' + tol + ')');
const NM = 1550, K0 = 2 * Math.PI / (NM * 1e-9);
const doc = els => ({ format: 'jekray', version: 1, name: 't', maxBounces: 20, minPower: 0.0001, light: { rays: true, envelope: true, field: true }, benches: [{ id: 'b1', name: 'B' }], tab: 'b1',
  elements: els.map(e => Object.assign({ bench: 'b1', angle: 0 }, e)) });
// (the laser stands 20 mm back with its waist at the bench's origin, where the particle is put: a laser's body beside the particle would shade it)
const laser = (o = {}) => Object.assign({ id: 'laser', type: 'source', name: 'Laser', x: -20, y: 0, wavelength: NM, gauss: true, w0: 0.05, z0: o.x === undefined ? 20 : 0, rays: 0, traceRays: false, power: 100, pol: 'p' }, o);
const particle = (o = {}) => Object.assign({ id: 'p', type: 'particle', name: 'Particle', x: 0.001, y: 0, angle: 90, trapMat: 'Fused silica', trapR: 150, trapMed: 'vacuum' }, o);
const det = (o = {}) => Object.assign({ id: 'det', type: 'detector', name: 'Detector', x: 100, y: 0, angle: 180, length: 10, diode: true }, o);   // (a bare photodiode: a face alone, as the far field is checked against)
// (a QPD with no gap, where a test reads the halves: in its housing, which takes nothing these tests count)
const qpd = (o = {}) => det(Object.assign({ qpd: true, gap: 0 }, o));
const ideal = (id, x, y, angle, f, dia) => ({ id, type: 'mask', name: id, x, y, angle, length: dia, amp: '1', delay: '-(sqrt(r^2+' + f * f + ')-' + f + ')/lambda', preset: 'custom' });
const open = async els => { const B = await openBench(doc(els)); B.trace(); return B; };
const S_of = id => SC.scatCache.get(id).S;
const reading = id => FF.detectorReading(getEl(id));
const rowOf = (id, part = 'p') => TR.lastTrace.scat.parts[part].rows.find(r => r.id === id);
/* the exact Mie far field of the sphere in the plane wave the answer took (its field at the particle, its way), at directions */
const exactFar = (S, dirs) => mieFarExact(mieCoeffs(S.x, S.m[0], S.m[1]), S.k, S.dir, S.far.refs[0].E, dirs);
const powerIn = (S, G, F) => { let s = 0; for (let i = 0; i < G.w.length; i++) { let a = 0; for (let q = 0; q < 6; q++) a += F[6 * i + q] ** 2; s += a * G.w[i]; } return s / (2 * Z0_OHM / S.nMed); };

test('a cone carries the power the far field puts into its solid angle', async () => {
  await open([laser(), particle()]);
  const S = S_of('p');
  assert.equal(S.model, 'mie'); assert.equal(S.plane, 1);
  const d0 = S.dir, side = [0, 1, 0], up = [0, 0, 1], diag = [Math.SQRT1_2, 0.5, 0.5];
  let worst = 0;
  for (const axis of [d0, side, up, diag, d0.map(v => -v)]) for (const halfDeg of [10, 30, 60]) {
    const half = halfDeg * Math.PI / 180, G = SL.coneDirs(axis, half), A = SL.coneAmps(S.far, 0, S.nMed, G.dirs, G.w);
    const got = A.P.reduce((a, v) => a + v, 0), fine = coneGrid(axis, half, 40, 80), want = powerIn(S, fine, exactFar(S, fine.dirs));
    near(got, want, 5e-3, 'cone of ' + halfDeg + '° about ' + axis.map(v => +v.toFixed(2)));               // N1
    worst = Math.max(worst, rel(got, want));
    // each ray's amplitudes carry its power against the cone's strongest
    let s = 0; for (let i = 0; i < G.n; i++) s += (A.J[4 * i] ** 2 + A.J[4 * i + 1] ** 2 + A.J[4 * i + 2] ** 2 + A.J[4 * i + 3] ** 2) * A.top;
    near(s, got, 1e-12, 'the rays’ amplitudes');
  }
  // two half spheres hold all of it                                                                           N2
  const both = [d0, d0.map(v => -v)].reduce((a, ax) => { const G = SL.coneDirs(ax, Math.PI / 2); return a + SL.coneAmps(S.far, 0, S.nMed, G.dirs, G.w).P.reduce((x, y) => x + y, 0); }, 0);
  near(both, S.Psca, 5e-3, 'forward and back halves against the scattered power');
  say('N1 worst cone power error', worst.toExponential(2), '; N2 two halves against P_sca', rel(both, S.Psca).toExponential(2));
});

test('six screens closing a box round the particle catch all the scattered light', async () => {
  const wall = (id, x, y, angle, o) => Object.assign({ id, type: 'screen', name: id, x, y, angle, length: 10, absorb: false }, o);
  await open([laser(), particle({ x: 0, y: 0 }), wall('w1', 5, 0, 180), wall('w2', -5, 0, 0), wall('w3', 0, 5, 270), wall('w4', 0, -5, 90),
    wall('top', 0, 0, 0, { z: 80, tip: -90 }), wall('bottom', 0, 0, 0, { z: 70, tip: 90 })]);
  const R = TR.lastTrace.scat.parts.p;
  assert.equal(R.state, 'ok');
  assert.equal(R.rows.length, 6, 'each wall catches some: ' + R.rows.map(r => r.name));
  const sum = R.rows.reduce((a, r) => a + r.share, 0);
  assert.ok(Math.abs(sum - 1) <= 0.05, 'the shares add to ' + sum);                                           // N3
  say('N3 six walls: the shares add to', sum.toFixed(5), R.rows.map(r => r.name + ' ' + r.share.toFixed(4)).join(', '));
  assert.ok(Math.abs(R.lostShare - (1 - sum)) < 1e-9 || R.lostShare === 0);
});

/* a cone's rays on a face against the exact field there: gives the largest differences */
function fieldCheck(S, C, elId) {
  const el = getEl(elId), P = S.pos, lmw = C.lmw, Z = Z0_OHM / S.nMed, f = { c: Math.cos(el.angle * Math.PI / 180), s: Math.sin(el.angle * Math.PI / 180) };
  // the phase the launch was turned by: the trace's own beam at the particle against the answer's field there
  const BF = FF.beamFieldAt(S.far.refs[0].beam, P[0], P[1], P[2]), b = TR.lastTrace.beams[S.far.refs[0].beam];
  const [S3, P3] = TR.polFrame([b.dx, b.dy, 0], b.par ? -1 : 1), ref = S.far.refs[0].E;
  let re = 0, im = 0;
  for (let q = 0; q < 3; q++) { const vr = BF.E[0] * S3[q] + BF.E[2] * P3[q], vi = -(BF.E[1] * S3[q] + BF.E[3] * P3[q]); re += ref[2 * q] * vr + ref[2 * q + 1] * vi; im += ref[2 * q] * vi - ref[2 * q + 1] * vr; }
  const rot = Math.atan2(im, re);
  const rays = C.rays.filter(r => r.dA > 0);
  const dirs = new Float64Array(3 * rays.length), dist = [];
  rays.forEach((r, i) => { const h = r.h[0], v = [h.x - P[0], h.y - P[1], h.z - P[2]], l = Math.hypot(...v); dist.push(l); for (let q = 0; q < 3; q++) dirs[3 * i + q] = v[q] / l; });
  const F = exactFar(S, dirs);
  let peak = 0, dAmp = 0, dPol = 0, dPh = 0, dAbs = 0;
  const want = rays.map((r, i) => {
    // the exact field at the hit as the faces write it (conjugated), per root of face area, in the units the rays' amplitudes have:
    // F e^{i(kr + rot)} / r in V/m; its power through the face per mm^2 against the mW a unit ray carries
    const rm = dist[i] * 1e-3, nrm = [-f.c * Math.cos((el.tip || 0) * Math.PI / 180), -f.s * Math.cos((el.tip || 0) * Math.PI / 180), -Math.sin((el.tip || 0) * Math.PI / 180)];
    const cosg = Math.abs(dirs[3 * i] * nrm[0] + dirs[3 * i + 1] * nrm[1] + dirs[3 * i + 2] * nrm[2]);
    const g = Math.sqrt(cosg / (2 * Z) * 1e-3 / lmw) / rm, ph = K0 * rm + rot, c = Math.cos(ph), s = Math.sin(ph), o = [];
    for (let q = 0; q < 3; q++) { const fr = F[6 * i + 2 * q], fi = F[6 * i + 2 * q + 1]; o.push(g * (fr * c - fi * s), -g * (fr * s + fi * c)); }
    peak = Math.max(peak, Math.hypot(...o));
    return o;
  });
  const got = rays.map(r => r.E.map(v => v / Math.sqrt(r.dA)));
  const centre = rays.reduce((a, r, i) => (Math.hypot(r.u, r.v) < Math.hypot(rays[a].u, rays[a].v) ? i : a), 0);
  const phaseOf = (o, w) => { let pr = 0, pi = 0; for (let q = 0; q < 6; q += 2) { pr += w[q] * o[q] + w[q + 1] * o[q + 1]; pi += w[q] * o[q + 1] - w[q + 1] * o[q]; } return Math.atan2(pi, pr); };   // arg of conj(w) . o
  const off0 = phaseOf(got[centre], want[centre]);
  rays.forEach((r, i) => {
    dAmp = Math.max(dAmp, Math.abs(Math.hypot(...got[i]) - Math.hypot(...want[i])) / peak);
    // its phase against the centre ray's (across the aperture), where the field is not near nothing
    if (Math.hypot(...want[i]) > 0.05 * peak) { let d = phaseOf(got[i], want[i]) - off0; d = Math.atan2(Math.sin(d), Math.cos(d)); dPh = Math.max(dPh, Math.abs(d)); }
    // each component, with the centre ray's phase offset taken off: the polarisation
    const c = Math.cos(off0), s = Math.sin(off0);
    for (let q = 0; q < 6; q += 2) dPol = Math.max(dPol, Math.hypot(got[i][q] - (want[i][q] * c - want[i][q + 1] * s), got[i][q + 1] - (want[i][q] * s + want[i][q + 1] * c)) / peak);
  });
  dAbs = Math.abs(off0);
  return { n: rays.length, dAmp, dPh, dAbs, dPol };
}
test('a cone’s field at a face is the Mie far field: amplitude, phase and polarisation', async () => {
  // light polarised out of the plane, so the side detector sits in the pattern's bright belt
  await open([laser({ pol: 's' }), particle(), det({ id: 'side', x: 0.001, y: 20, angle: 270, length: 10 }), det({ id: 'fwdish', x: 20, y: 12, angle: 211, length: 8 })]);
  const S = S_of('p');
  for (const id of ['side', 'fwdish']) {
    const C = FF.scatFace(getEl(id)).find(c => !c.wave), R = fieldCheck(S, C, id);
    assert.ok(R.n >= 150, id + ': ' + R.n + ' rays with their tubes');
    say('N4-N7', id, 'amplitude', R.dAmp.toExponential(2), 'of the peak; phase across', R.dPh.toExponential(2), 'rad; centre phase', R.dAbs.toExponential(2), 'rad; polarisation', R.dPol.toExponential(2), 'of the peak');
    assert.ok(R.dAmp <= 0.01, id + ': amplitude off by ' + R.dAmp + ' of the peak');                     // N4
    assert.ok(R.dPh <= 0.02, id + ': phase across the aperture off by ' + R.dPh + ' rad');               // N5
    assert.ok(R.dAbs <= 0.02, id + ': the centre ray’s phase against the driving beam off by ' + R.dAbs + ' rad');   // N6
    assert.ok(R.dPol <= 0.01, id + ': a component off by ' + R.dPol + ' of the peak');                   // N7
  }
});
test('a cone out of the bench plane: its power and its field', async () => {
  // a detector 12 mm above the beam height and 12 mm to the side, tipped down to face the particle
  await open([laser({ pol: 'linear', polAngle: 30 }), particle(), det({ id: 'high', x: 0.001, y: 12, z: 87, angle: 270, tip: -45, length: 6 })]);
  const S = S_of('p'), el = getEl('high'), C = FF.scatFace(el).find(c => !c.wave);
  assert.ok(C && C.rays.length >= 150, 'the raised detector catches the cone');
  const got = C.rays.reduce((a, r) => a + r.pw, 0) * C.lmw * 1e-3;
  // the far field over the detector's disc, straight: the disc 16.97 mm off, square to the line to the particle
  const axis = [0, Math.SQRT1_2, Math.SQRT1_2], half = Math.atan(3 / Math.hypot(12, 12)), fine = coneGrid(axis, half, 40, 80);
  near(got, powerIn(S, fine, exactFar(S, fine.dirs)), 0.01, 'power on the raised detector');             // N8
  near(rowOf('high').P, got, 1e-9, 'its row');
  const R = fieldCheck(S, C, 'high');                                                                  // N9
  say('N8 raised detector power error', rel(got, powerIn(S, fine, exactFar(S, fine.dirs))).toExponential(2), '; N9 amplitude', R.dAmp.toExponential(2), 'phase across', R.dPh.toExponential(2), 'centre', R.dAbs.toExponential(2), 'polarisation', R.dPol.toExponential(2));
  assert.ok(R.dAmp <= 0.01 && R.dPh <= 0.02 && R.dAbs <= 0.02 && R.dPol <= 0.01, JSON.stringify(R));
  // and it is drawn off the plane: its rays rise
  assert.ok(TR.lastTrace.rays.some(r => r.sc && r.zs && r.zs[r.zs.length - 1] > 80));
});

test('the light on a particle is polarised as the laser is set: an angle across the bench on the side the rays have it', async () => {
  // (p is along d × s, the beam's right: along +y for light along +x is its left)
  for (const a of [30, -30]) {
    await open([laser({ pol: 'linear', polAngle: a }), particle(), det({ id: 'side', x: 0.001, y: -20, angle: 90 })]);
    const e = S_of('p').far.refs[0].E, up = Math.hypot(e[4], e[5]), left = (e[2] * e[4] + e[3] * e[5]) / up;
    near(left / up, -1 / Math.tan(a * Math.PI / 180), 0.01, 'its field to the left against up, set to ' + a);
  }
});
test('scattered light is light of the driving laser: it interferes with a local oscillator split from it, and not with another laser', async () => {
  const f = 10, bench = (lo, ph) => [laser({ pol: 's' }), particle(), ideal('lens', 0.001, f, 90, f, 6.3),
    { id: 'bs', type: 'cube', name: 'Splitter', x: 0.001, y: 25, angle: 0, size: 12.7, reflect: 50 },
    Object.assign({ id: 'lo', type: 'source', name: 'LO', x: -30, y: 25, angle: 0, wavelength: NM, gauss: true, w0: 1, z0: 0, rays: 0, traceRays: false, power: 1, pol: 's' }, lo ? { splitFrom: 'laser', splitPhase: ph } : {}),
    det({ id: 'pd', x: 0.001, y: 45, angle: 270, length: 10 })];
  const read = async (lo, ph) => { await open(bench(lo, ph)); const r = reading('pd'); return { cross: r.scat.cross, own: r.scat.mw - r.scat.cross, mw: r.mw }; };
  const a = await read(true, 0), S = S_of('p'), Aarr = FF.faceArrivals(getEl('pd'))[0], b = await read(true, 90);
  const amp = Math.hypot(a.cross, b.cross), Plo = a.mw - a.cross - a.own;
  // the overlap of the LO's Gaussian with the collimated scattered field, from the exact Mie pattern and the lens's mapping:
  // eta = f^2 |Int g F_z cos^-3/2 dOmega|^2 / Int |F|^2 dOmega over the lens
  const w = FF.qW(Aarr.qx, Aarr.lam0), half = Math.atan(3.15 / f), G = coneGrid([0, 1, 0], half, 40, 80), F = exactFar(S, G.dirs);
  let or = 0, oi = 0, pp = 0;
  for (let i = 0; i < G.w.length; i++) {
    const ct = G.dirs[3 * i + 1], rho = f * Math.sqrt(1 - ct * ct) / ct, g = Math.sqrt(2 / Math.PI) / w * Math.exp(-rho * rho / (w * w)) * Math.pow(ct, -1.5) * G.w[i];
    or += g * F[6 * i + 4]; oi += g * F[6 * i + 5];
    let s = 0; for (let q = 0; q < 6; q++) s += F[6 * i + q] ** 2; pp += s * G.w[i];
  }
  const eta = f * f * (or * or + oi * oi) / pp;
  assert.ok(eta > 0.02 && eta < 1, 'the overlap ' + eta);
  near(amp, 2 * Math.sqrt(Plo * a.own * eta), 0.02, 'the interference term’s amplitude over the LO’s phase');    // N10
  assert.ok(Math.abs(a.cross) > 0.05 * amp || Math.abs(b.cross) > 0.05 * amp);
  say('N10 interference amplitude', amp.toExponential(5), 'mW against', (2 * Math.sqrt(Plo * a.own * eta)).toExponential(5), '(', rel(amp, 2 * Math.sqrt(Plo * a.own * eta)).toExponential(2), '); terms at 0 and 90 deg', a.cross.toExponential(4), b.cross.toExponential(4), '; overlap', eta.toFixed(4));
  // a quarter wave on: the term has moved from one quadrature to the other, and half a wave on it changes sign
  const c = await read(true, 180);
  near(c.cross, -a.cross, 1e-6, 'half a wave on the LO');
  // another laser: powers only
  const d = await read(false, 0);
  assert.ok(Math.abs(d.cross) <= 1e-9 * Plo, 'no interference with a separate laser: ' + d.cross);                        // N11
  say('N11 separate laser: interference', d.cross);
});

test('energy: a detector that takes in the beam reads the extinction (a wide beam)', async () => {
  for (const [mat, r] of [['Fused silica', 150], ['Au', 50]]) {
    const els = on => [laser(), particle({ trapMat: mat, trapR: r, scatLight: on }), det({ length: 10 })];
    await open(els(true));
    const S = S_of('p'), on = reading('det'), caught = rowOf('det').P * 1e3;
    await open(els(false));
    const off = reading('det');
    // Mie's own extinction for a plane wave of the beam's irradiance at its waist
    const Q = mieQ(mieCoeffs(S.x, S.m[0], S.m[1])), I0 = 2 * 0.1 / (Math.PI * 0.05e-3 ** 2), Pext = Q.Qext * Math.PI * (r * 1e-9) ** 2 * I0 * 1e3, Pabs = Q.Qabs * Math.PI * (r * 1e-9) ** 2 * I0 * 1e3;
    const want = -(Pext - caught);
    assert.ok(Math.abs((on.mw - off.mw) - want) <= 0.02 * Pext, mat + ': the reading changes by ' + (on.mw - off.mw) + ' mW, against ' + want + ' (extinction ' + Pext + ', caught ' + caught + ')');   // N12, N13
    near(on.scat.mw - on.scat.cross, caught, 1e-6, 'its own power on the detector');
    say('N12/N13', mat, 'change', ((on.mw - off.mw) * 1e6).toFixed(4), 'nW against', (want * 1e6).toFixed(4), '; off by', (100 * Math.abs((on.mw - off.mw) - want) / Pext).toFixed(3), '% of P_ext', (Pext * 1e6).toFixed(4), 'nW');
    if (mat === 'Au') assert.ok(Pabs > Pext - Pabs, 'gold of this size absorbs more than it scatters');
    // what is lost is what the particle absorbs and what it scatters past the detector
    near(off.mw - on.mw, Pabs + (S.Psca * 1e3 - caught), 0.02 * Pext / (off.mw - on.mw) + 1e-12, mat + ': absorbed and scattered away');
  }
});
const tight = (on, D = det) => [laser({ x: -30, w0: 1.5, rays: 0 }), ideal('obj', 0, 0, 0, 2, 5.333), particle({ x: 2, y: 0, scatLight: on }), ideal('col', 4, 0, 0, 2, 5.333), D({ x: 10, length: 8 })];
test('energy: the tight focus, its forward scatter and its beam through one collection lens', async () => {
  await open(tight(true));
  const S = S_of('p'), on = reading('det'), caught = rowOf('col').P * 1e3;
  assert.equal(S.pupils, 1); assert.ok(S.waves > 500);
  await open(tight(false));
  const off = reading('det'), Pext = S.Pext * 1e3;
  // (in a focus the interference is the optical theorem wave by wave, each wave's share put where its ray lands: with every
  // wave on the detector the sum is the extinction itself, so this checks that they all arrive and are counted once)
  assert.ok(Math.abs((on.mw - off.mw) - -(Pext - caught)) <= 0.05 * Pext, 'the reading changes by ' + (on.mw - off.mw) + ' mW, against ' + -(Pext - caught));   // N14
  near(on.scat.cross, -Pext, 1e-6, 'the interference');
  say('N14 tight focus: change', ((on.mw - off.mw) * 1e3).toFixed(5), 'uW against', (-(Pext - caught) * 1e3).toFixed(5), '; interference', (on.scat.cross * 1e3).toFixed(5), 'against -P_ext', (-Pext * 1e3).toFixed(5));
  await open(tight(true, qpd)); const Q = reading('det').qpd;
  assert.ok(Math.abs(Q.x.mw) < 1e-9 && Math.abs(Q.y.mw) < 1e-9, 'a centred particle gives a QPD no X or Y');
});

test('a split detector reads the particle’s place in a focus', async () => {
  // a gentle focus (waist 6.6 um), a 100 nm sphere moved across it in the bench plane, a collection lens, a split detector
  const w0 = 0.15, f = 2, wf = NM * 1e-6 * f / (Math.PI * w0), els = y => [laser({ x: -0.01, w0, pol: 's' }), ideal('obj', 0, 0, 0, f, 2.4), particle({ x: f, y, trapR: 50 }), ideal('col', 2 * f, 0, 0, f, 2.4), qpd({ x: 10, length: 4 })];
  const sig = async y => { await open(els(y)); const r = reading('det'); return r.qpd.x.mw / r.mw; };
  const x = 0.05 * wf, sp = await sig(x), sm = await sig(-x), sh = await sig(x / 2);
  assert.ok(Math.abs(sp + sm) <= 0.01 * Math.abs(sp), 'odd in the displacement: ' + sp + ' and ' + sm);                    // N15
  near(sh, sp / 2, 0.02, 'linear near the middle');                                                                       // N16
  // the slope against jek/tools/validation/scripts/scatter_position.py (an independent integration of the two far fields)
  const slope = (sp - sm) / (2 * x * 1e3);                                                // per um
  near(Math.abs(slope), SLOPE_REF, 0.03, 'the slope at the middle, per µm');                                        // N17
  say('N15 oddness', (Math.abs(sp + sm) / Math.abs(sp)).toExponential(2), '; N16 S(x/2)/(S(x)/2)', (sh / (sp / 2)).toFixed(5), '; N17 slope', Math.abs(slope).toExponential(5), 'against', SLOPE_REF, '(', rel(Math.abs(slope), SLOPE_REF).toExponential(2), ')');
  assert.ok(await sig(0) === 0 || Math.abs(await sig(0)) < 1e-3 * Math.abs(sp));
});
/* scatter_position.py: |d(S)/dx| at the middle for this bench (1550 nm, waist 6.5784 um, silica n = 1.44402, radius 50 nm), per um */
const SLOPE_REF = 4.31569e-6;

test('the power a lens collects is the pattern’s over its cone', async () => {
  // NA 0.5 lenses (f = 2, 2.309 across) ahead of the tight focus and at 90° to it
  const els = [laser({ x: -30, w0: 1.5 }), ideal('obj', 0, 0, 0, 2, 5.333), particle({ x: 2, y: 0, scatNA: 0.5, scatDir: 'fwd' }), ideal('fwd', 4, 0, 0, 2, 2.3094), det({ id: 'dF', x: 10, length: 6 }),
    ideal('side', 2, 2, 90, 2, 2.3094), det({ id: 'dS', x: 2, y: 8, angle: 270, length: 6 })];
  const B = await open(els), S = S_of('p');
  near(rowOf('fwd').P, S.collect.P, 5e-3, 'the forward lens’s share against the pattern’s cone');               // N18
  near(reading('dF').scat.mw - reading('dF').scat.cross, rowOf('fwd').P * 1e3, 0.01, 'the detector behind it');             // N19
  near(reading('dS').mw, rowOf('side').P * 1e3, 0.01, 'the side detector reads what the side lens collects');
  say('N18 forward lens share against the engine cone', rel(rowOf('fwd').P, S.collect.P).toExponential(2), '; N19 detector behind', rel(reading('dF').scat.mw - reading('dF').scat.cross, rowOf('fwd').P * 1e3).toExponential(2), ', side detector', rel(reading('dS').mw, rowOf('side').P * 1e3).toExponential(2));
  await open(els.map(e => (e.type === 'particle' ? Object.assign({}, e, { scatDir: 'side' }) : e)));
  assert.equal(S_of('p').collect.dir, 'side');
  near(rowOf('side').P, S_of('p').collect.P, 5e-3, 'the side lens: its share');                                          // N18
  say('N18 side lens share against the engine cone', rel(rowOf('side').P, S_of('p').collect.P).toExponential(2));
  // the script's call gives the rows
  const R = (await open(els)).scattered('Particle');
  assert.equal(R.state, 'ok');
  near(R.rows.reduce((a, r) => a + r.P, 0) + R.lost, R.Psca, 1e-5, 'the rows and what is lost are the scattered power');      // (the script's figures are rounded to six)
  // and the data export has them, a reading each
  const T = (await open(els)).data(['readouts'])[0], whats = T.cols.find(c => c.key === 'reading' || /reading/i.test(c.name)).values;
  assert.ok(whats.includes('Scattered light not collected') && whats.includes('Scattered light caught by fwd') && whats.includes('Scattered light on it'), 'the readouts table: ' + whats.filter(w => /catter/.test(w)).join(', '));
});

test('a screen’s particle opens as a Particle part and reads as it did, and a particle changes nothing of the beam', async () => {
  // the example bench as it was before the Particle part: the figures it gave then (run on the code as it was, commit e54db8d4),
  // less 8.2e-4 since a steep focus's pupil takes the round field by its series (vector-focus.js: a straight line between
  // the samples of a 256-point grid put that much on the peak; the tipped focus, by the 2D field, had it right)
  const old = [laser({ id: 'laser', x: -30, w0: 1.5, rays: 7, traceRays: true, width: 3, pattern: 'hex' }), ideal('obj', 0, 0, 0, 2, 5.333),
    { id: 'particle', type: 'screen', name: 'Particle at the focus', x: 2, y: 0, angle: 180, length: 0.1, absorb: false, trap: 'sphere', trapMat: 'Fused silica', trapR: 150, trapMed: 'vacuum', scatNA: 0.5, scatDir: 'back' }];
  const B = await open(old), S = await B.scatter('Particle at the focus particle');
  near(S.Psca, 0.00012655093745271483, 1e-9, 'scattered power');                                                             // N20
  near(S.collect.P, 0.000010233824053466721, 1e-9, 'collected power');
  near(S.Csca, 1.8069657930882826e-15, 1e-9, 'scattering cross-section');
  // (it is a Particle part now, so its scattered light is on the bench too)
  assert.ok(TR.lastTrace.scat && TR.lastTrace.scat.parts['particle-particle'], 'the moved particle sends its light onto the bench');
  // a Particle part with its light off, and no particle: the same reading to the last figure
  await open(tight(false));
  const off = reading('det').mw;
  await open(tight(false).filter(e => e.type !== 'particle'));
  assert.ok(Math.abs(reading('det').mw - off) <= 1e-12 * off, 'reading with the particle’s light off ' + off + ', with no particle ' + reading('det').mw);   // N21
  // and with its light on the beams are the same beams
  await open(tight(true));
  assert.equal(TR.lastTrace.beams.length, 3);
});

test('what is launched is bounded, and stale answers are held to the beam they were worked out for', async () => {
  await open(tight(true));
  const R = TR.lastTrace.scat.parts.p;
  assert.ok(R.probed <= 200 + 2 * SL.SC_RINGS * SL.SC_SPOKES * 3, 'probe rays: ' + R.probed);
  assert.ok(R.launched <= (SL.SC_MAX_CONES + 2) * SL.SC_RINGS * SL.SC_SPOKES * 3 + 4200, 'launched: ' + R.launched);
  // the fan is a picture: its rays are not in the trace's rays, and no face has them
  const fan = TR.lastTrace.scat.fans[0];
  assert.ok(fan.n > 100 && fan.nPlane === 48);
  assert.ok(TR.lastTrace.rays.every(r => !r.sc || r.src.startsWith('p~s')));
  // the fan off: the same readings
  const with1 = reading('det').mw;
  await open(tight(true).map(e => (e.type === 'particle' ? Object.assign({}, e, { scatFan: false }) : e)));
  assert.equal(reading('det').mw, with1);
  assert.equal(TR.lastTrace.scat.fans[0].on, false);
});

/* ---------- Cones adding as fields with each other ---------- */
// Int over a disc (radius a, centre c, facing -y: its points c + (u, 0, v)) of f(point) dA, on a polar grid
const overDisc = (c, a, f) => { let s = 0; const nr = 60, np = 96; for (let i = 0; i < nr; i++) { const r = a * (i + 0.5) / nr; for (let j = 0; j < np; j++) { const p = 2 * Math.PI * (j + 0.5) / np; s += f([c[0] + r * Math.cos(p), c[1], c[2] + r * Math.sin(p)]) * r * (a / nr) * (2 * Math.PI / np); } } return s; };
test('one particle seen directly and in a mirror: the two cones add as fields on the detector', async () => {
  // light polarised out of the plane; a detector 0.4 mm across 20 mm to the side; a small flat mirror 15 mm to the other side, facing it
  const Y = 20, a = 0.2, Lm = 15, lam = NM * 1e-6, bench = d => [laser({ pol: 's' }), particle({ x: 0, y: 0 }), det({ id: 'pd', x: 0, y: Y, angle: 270, length: 2 * a }),
    { id: 'm', type: 'mirror', name: 'Mirror', x: 0, y: -(Lm + d), angle: 90, length: 0.3, reflect: 100 }];
  const got = [], want = [];
  for (const d of [0, lam / 8, lam / 4, 3 * lam / 8, lam / 2]) {
    await open(bench(d));
    const r = reading('pd'), S = S_of('p'), Z = Z0_OHM / S.nMed, P = S.pos, k = K0 * 1e-3;                     // k per mm
    assert.equal(r.scat.cones, 2, 'the direct cone and the mirror’s');
    // the two waves at a point of the detector, from the exact far field: straight from the particle, and from its image in the
    // mirror (the mirror turns the field over: the parts along its face change sign), each F e^{ikr} / r
    const E = X => {
      const v1 = [X[0] - P[0], X[1] - P[1], X[2] - P[2]], r1 = Math.hypot(...v1), img = [P[0], -2 * (Lm + d) - P[1], P[2]], v2 = [X[0] - img[0], X[1] - img[1], X[2] - img[2]], r2 = Math.hypot(...v2);
      const F = exactFar(S, Float64Array.of(v1[0] / r1, v1[1] / r1, v1[2] / r1, v2[0] / r2, -v2[1] / r2, v2[2] / r2));
      const c1 = Math.cos(k * r1), s1 = Math.sin(k * r1), c2 = Math.cos(k * r2), s2 = Math.sin(k * r2), o = [[], []];
      for (let q = 0; q < 3; q++) {
        o[0].push((F[2 * q] * c1 - F[2 * q + 1] * s1) / r1, (F[2 * q] * s1 + F[2 * q + 1] * c1) / r1);
        const sg = q === 1 ? 1 : -1, fr = sg * F[6 + 2 * q], fi = sg * F[7 + 2 * q];
        o[1].push((fr * c2 - fi * s2) / r2, (fr * s2 + fi * c2) / r2);
      }
      return o;
    };
    // powers through the face in mW (fields in V/m with r in mm: 1e6 for the areas, 1e3 to mW, 1e-6 mm^2 to m^2)
    const sc = 1e3 / (2 * Z), dot = (A, B) => A.reduce((x, v, i) => x + v * B[i], 0), c = [P[0], Y, P[2]];
    const P1 = sc * overDisc(c, a, X => { const e = E(X)[0]; return dot(e, e); }), P2 = sc * overDisc(c, a, X => { const e = E(X)[1]; return dot(e, e); });
    const cross = sc * overDisc(c, a, X => { const e = E(X); return 2 * dot(e[0], e[1]); });
    const own = r.scat.mw - r.scat.cross - r.scat.mutual;
    near(own, P1 + P2, 0.02, 'the two cones’ own powers, mirror moved ' + (d / lam).toFixed(3) + ' waves');
    assert.ok(Math.abs(r.scat.mutual - cross) <= 0.02 * 2 * Math.sqrt(P1 * P2), 'mirror moved ' + (d / lam).toFixed(3) + ' waves: the cones interfere by ' + r.scat.mutual + ' mW, against ' + cross + ' (2 sqrt(P1 P2) = ' + 2 * Math.sqrt(P1 * P2) + ')');   // F1
    got.push(r.mw); want.push(P1 + P2 + cross);
    say('F1 mirror +' + (d / lam).toFixed(3) + ' waves: mutual', r.scat.mutual.toExponential(5), 'against', cross.toExponential(5), '; off by', (Math.abs(r.scat.mutual - cross) / (2 * Math.sqrt(P1 * P2))).toExponential(2), 'of 2 sqrt(P1 P2) =', (2 * Math.sqrt(P1 * P2)).toExponential(4), '; reading', r.mw.toExponential(5), 'against', (P1 + P2 + cross).toExponential(5));
  }
  const swing = v => Math.max(...v) - Math.min(...v);
  near(swing(got), swing(want), 0.02, 'the fringe as the mirror moves half a wave');                                         // F2
  assert.ok(swing(want) > 0.5 * Math.min(...want), 'a fringe worth the name');
  say('F2 fringe', swing(got).toExponential(5), 'against', swing(want).toExponential(5));
});
test('two particles: in one laser’s light their cones add as fields, in two lasers’ as powers', async () => {
  // (the second sphere 32 waves on along the beam, less the beam's Gouy phase over that far: lit in step with the first)
  const Y = 20, a = 0.2, w0 = 0.05, zR = Math.PI * w0 * w0 / (NM * 1e-6), dx = 32 * NM * 1e-6 + Math.atan(32 * NM * 1e-6 / zR) / (K0 * 1e-3);
  const els = two => [laser({ pol: 's' }), particle({ x: 0, y: 0 }), particle({ id: 'p2', name: 'Particle 2', x: two ? 0 : dx, y: two ? -0.4 : 0 }),
    ...(two ? [laser({ id: 'laser2', name: 'Laser 2', y: -0.4, z0: 20, pol: 's' })] : []), det({ id: 'pd', x: dx / 2, y: Y, angle: 270, length: 2 * a })];
  await open(els(false));
  const r = reading('pd'), S1 = S_of('p'), S2 = S_of('p2'), Z = Z0_OHM / S1.nMed, k = K0 * 1e-3;
  assert.equal(r.scat.cones, 2);
  // each sphere's exact far field in the beam's field where it is: the size the answer has, the phase the beam's own (k z less its Gouy phase)
  const amp = S => Math.hypot(...S.far.refs[0].E), ph = z => k * z - Math.atan(z / zR);
  const far = (S, z, dirs) => { const C = mieCoeffs(S.x, S.m[0], S.m[1]), e = amp(S); return mieFarExact(C, S.k, S.dir, [0, 0, 0, 0, e * Math.cos(ph(z)), e * Math.sin(ph(z))], dirs); };
  const E = X => [[S1, S1.pos, 0], [S2, S2.pos, dx]].map(([S, P, z]) => {
    const v = [X[0] - P[0], X[1] - P[1], X[2] - P[2]], rr = Math.hypot(...v), F = far(S, z, Float64Array.of(v[0] / rr, v[1] / rr, v[2] / rr)), c = Math.cos(k * rr), s = Math.sin(k * rr), o = [];
    for (let q = 0; q < 3; q++) o.push((F[2 * q] * c - F[2 * q + 1] * s) / rr, (F[2 * q] * s + F[2 * q + 1] * c) / rr);
    return o;
  });
  const sc = 1e3 / (2 * Z), dot = (A, B) => A.reduce((x, v, i) => x + v * B[i], 0), c = [dx / 2, Y, S1.pos[2]];
  const P1 = sc * overDisc(c, a, X => { const e = E(X)[0]; return dot(e, e); }), P2 = sc * overDisc(c, a, X => { const e = E(X)[1]; return dot(e, e); });
  const cross = sc * overDisc(c, a, X => { const e = E(X); return 2 * dot(e[0], e[1]); });
  assert.ok(Math.abs(cross) > 0.2 * 2 * Math.sqrt(P1 * P2), 'the two interfere visibly here: ' + cross);
  assert.ok(Math.abs(r.scat.mutual - cross) <= 0.02 * 2 * Math.sqrt(P1 * P2), 'the cones interfere by ' + r.scat.mutual + ' mW, against ' + cross + ' (2 sqrt(P1 P2) = ' + 2 * Math.sqrt(P1 * P2) + ')');   // F3
  say('F3 two particles: mutual', r.scat.mutual.toExponential(5), 'against', cross.toExponential(5), '; off by', (Math.abs(r.scat.mutual - cross) / (2 * Math.sqrt(P1 * P2))).toExponential(2), 'of 2 sqrt(P1 P2)');
  // the second particle in a second laser's beam: powers only
  await open(els(true));
  const r2 = reading('pd');
  assert.equal(r2.scat.cones, 2);
  assert.ok(Math.abs(r2.scat.mutual) <= 1e-9 * r2.scat.mw && r2.scat.mw > 0, 'two lasers: ' + r2.scat.mutual);                 // F4
  say('F4 two lasers: mutual', r2.scat.mutual, 'of', r2.scat.mw);
});

/* ---------- The tight focus's position signal against an independent reference ---------- */
/* jek/tools/validation/scripts/scatter_position_focus.py, the bench's lens as it is (a thin mask): |dS/dx| at the middle, per um, for
   the 300 nm sphere in the NA 0.8 focus of the example bench, light polarised out of the plane and in it */
const FOCUS_REF = { s: 0.0392926, p: 0.0323136 };
test('a split detector reads the particle\u2019s place in the tight focus as the angular spectrum and Mie theory give it', async () => {
  for (const pol of ['s', 'p']) {
    const sig = async y => { await open(tight(true, qpd).map(e => (e.type === 'source' ? Object.assign({}, e, { pol }) : e.type === 'particle' ? Object.assign({}, e, { y }) : e))); const r = reading('det'); return r.qpd.x.mw / r.mw; };
    const h = 1e-5, a = await sig(h), b = await sig(-h), slope = Math.abs(a - b) / (2 * h * 1e3);
    assert.ok(Math.abs(a + b) <= 0.01 * Math.abs(a), 'odd in the displacement');
    near(slope, FOCUS_REF[pol], 0.05, 'the slope at the middle, light polarised ' + (pol === 's' ? 'out of the plane' : 'in the plane') + ', per \u00b5m');   // P3, P4
    say('P3/P4 tight focus,', pol, ': slope', slope.toExponential(6), 'per um against', FOCUS_REF[pol], '(', rel(slope, FOCUS_REF[pol]).toExponential(2), ')');
  }
});

/* ---------- A particle in the focus of a real glass lens ---------- */
/* jek/tools/validation/ref/scatter-real-lens.json (scatter_position_focus.py): a plano-hyperbolic asphere in N-BK7 traced in Python from
   its prescription, the focus built as plane waves with the energy kept along each ray, the sphere by Mie theory */
const { readFileSync } = await import('node:fs');
const LENS = JSON.parse(readFileSync(new URL('../../../validation/ref/scatter-real-lens.json', import.meta.url), 'utf8'));
// (the lens of N-BK7's index and nothing taken in its glass, as the reference has it)
const realLens = (o = {}) => {
  const P = LENS.prescription, Tk = P.thickness_mm, semi = P.semi_aperture_mm, F0 = Tk / 2 + P.vertex_to_focus_mm, coat = o.coat || { mode: 'custom', R: 0 };
  const lens = (id, x, flip) => ({ id, type: 'lens', name: id, x, y: 0, angle: flip ? 180 : 0, diameter: +(2 * semi + 0.2).toFixed(4), surfaces: [{ R: null, coat, semi }, { R: P.R_mm, k: P.k, coat, semi }], gaps: [Tk], materials: [{ glass: 'custom', n: refIndex({ glass: 'N-BK7' }, NM) }] });
  return [laser({ x: -30, w0: 1.7, pol: o.pol || 's' }), lens('obj', 0, false), particle(Object.assign({ x: F0, y: o.y || 0 }, o.part || {})),
    ...(o.col === false ? [] : [lens('col', 2 * F0, true), qpd({ x: 2 * F0 + 12, length: 9 })])];
};
test('a particle in the focus of a real asphere: the focus traced through the lens against an independent trace of the same prescription', async () => {
  const C = LENS.cases.coated;
  await open(realLens());
  const S = S_of('p'), on = reading('det'), row = rowOf('col');
  assert.deepEqual(S.routes, ['traced']); assert.equal(S.pupils, 1);                                                          // G0
  const line = async key => { const x = [], I = [], ax = []; for (let i = -8; i <= 8; i++) { await open(realLens({ col: false, part: { [key]: i * 0.18 } })); const s = S_of('p'), e = s.far.refs[0].E; x.push(i * 0.18); I.push(s.I0); ax.push((e[0] * e[0] + e[1] * e[1]) / e.reduce((a, v) => a + v * v, 0) * s.I0); } return { x, I, ax }; };
  const fwhm = (x, I) => { const m = Math.max(...I), i0 = I.indexOf(m), cr = (a, b) => x[a] + (x[b] - x[a]) * (m / 2 - I[a]) / (I[b] - I[a]); let lo, hi; for (let i = i0; i > 0; i--) if (I[i - 1] < m / 2) { lo = cr(i - 1, i); break; } for (let i = i0; i < x.length - 1; i++) if (I[i + 1] < m / 2) { hi = cr(i, i + 1); break; } return hi - lo; };
  const A = await line('scatDx'), U = await line('scatDy');
  near(fwhm(A.x, A.I), C.fwhm_across_um, 0.02, 'width of the focus across the polarisation');                                 // G1
  near(fwhm(U.x, U.I), C.fwhm_along_um, 0.02, 'width of the focus along the polarisation');
  near(S.I0, C.peak_irradiance, 0.02, 'peak irradiance');                                                                     // G2
  near(Math.max(...U.ax) / S.I0, C.axial_ratio, 0.05, 'the field along the axis over the peak');                              // G3
  near(S.Psca, C.Psca_W, 0.02, 'scattered power');                                                                            // G5
  near(row.share, C.share_collected, 0.01, 'share into the collection lens');                                                 // G6
  await open(realLens({ part: { scatLight: false } }));
  const off = reading('det');
  assert.ok(Math.abs((on.mw - off.mw) * 1e-3 + (S.Pext - row.P)) <= 1e-6 * S.Pext, 'energy: ' + (on.mw - off.mw) * 1e-3 + ' W against ' + -(S.Pext - row.P));   // G4 (by construction on this route)
  const slope = async (o, pol) => { await open(realLens(Object.assign({}, o, { pol, y: 1e-5 }))); const a = reading('det'); await open(realLens(Object.assign({}, o, { pol, y: -1e-5 }))); const b = reading('det'); return Math.abs(a.qpd.x.mw / a.mw - b.qpd.x.mw / b.mw) / 0.02; };
  const ss = await slope({}, 's'), sp = await slope({}, 'p');
  near(ss, C.slope_s_per_um, 0.05, 'slope, polarised out of the plane'); near(sp, C.slope_p_per_um, 0.05, 'slope, polarised in the plane');   // G7
  say('G1 widths', fwhm(A.x, A.I).toFixed(4), fwhm(U.x, U.I).toFixed(4), 'against', C.fwhm_across_um.toFixed(4), C.fwhm_along_um.toFixed(4), '; G2 peak', rel(S.I0, C.peak_irradiance).toExponential(2), '; G3 axial', rel(Math.max(...U.ax) / S.I0, C.axial_ratio).toExponential(2), '; G5 Psca', rel(S.Psca, C.Psca_W).toExponential(2), '; G6 share', rel(row.share, C.share_collected).toExponential(2), '; G7 slopes', rel(ss, C.slope_s_per_um).toExponential(2), rel(sp, C.slope_p_per_um).toExponential(2));
  // bare faces: each traced ray takes its own Fresnel loss into the focus
  await open(realLens({ coat: { mode: 'bare' } }));
  near(S_of('p').I0 / S.I0, LENS.cases.bare.peak_irradiance / C.peak_irradiance, 0.01, 'bare faces: the peak over the coated lens\u2019s');   // G8
  say('G8 bare over coated peak', (S_of('p').I0 / S.I0).toFixed(6), 'against', (LENS.cases.bare.peak_irradiance / C.peak_irradiance).toFixed(6));
});
/* G9: a Gaussian beam's transmission through each face is its footprint's, each sample at its own angle (trace.js, beamFootprintT).
   It failed while the beam took its axis ray's loss (0.849, 1.8% high); the light at this lens's edge meets the curved faces at up to 30 deg. */
test('bare faces: the beam\u2019s power behind both lenses, over the whole beam', async () => {
  await open(realLens({ part: { scatLight: false } })); const c = reading('det').mw;
  await open(realLens({ coat: { mode: 'bare' }, part: { scatLight: false } })); const b = reading('det').mw;
  near(b / c, LENS.cases.bare.both_lenses, 0.01, 'the beam behind both bare lenses over the coated bench\u2019s');           // G9
  say('G9', (b / c).toFixed(6), 'against', LENS.cases.bare.both_lenses.toFixed(6));
});

/* ---------- A retro-reflected focus ---------- */
/* jek/tools/validation/ref/scatter-retro.json (scatter_retro.py): the forward focus and its return through a second lens and a flat
   50% mirror, summed as plane waves with the mirror's phase; Mie theory through both; each detector's interference over what it catches */
const RETRO = JSON.parse(readFileSync(new URL('../../../validation/ref/scatter-retro.json', import.meta.url), 'utf8'));
const retro = (C, o = {}) => {
  // (QPDs where the slopes are read, o.qpd; bare photodiodes where the power is. The backward one 15 mm from the plate, where
  // the housings' sides once crowded the faint cone through the plate out of those followed: a cone onto a stop takes no place)
  const f = C.f_mm, dia = C.lens_diameter_mm, D = o.qpd ? qpd : det;
  return [laser({ x: -30, w0: 1.5, pol: o.pol || 's' }), { id: 'plate', type: 'mirror', name: 'plate', x: -10, y: 0, angle: 135, length: 24, reflect: 50, transmit: 50 },
    ideal('obj', 0, 0, 0, f, dia), particle(Object.assign({ x: f, y: o.y || 0, scatLight: o.light !== false }, o.part || {})), ideal('col', 2 * f, 0, 0, f, dia),
    { id: 'M', type: 'mirror', name: 'M', x: f + C.focus_to_mirror_mm + (o.step || 0) * 1.55e-3 / 16, y: 0, angle: 180, length: dia + 2, reflect: 50, transmit: 50 },
    D({ id: 'dF', x: f + C.focus_to_mirror_mm + 7, length: dia + 3 }), D({ id: 'dB', x: -10, y: -15, angle: 90, length: dia + 3 }),
    // (the gentle objective leaves the backward detector a clear line to the particle past its rim; the reference reads only the
    // light through the lens: a stop the lens's size)
    ...(f > 5 ? [{ id: 'st', type: 'stop', name: 'Stop', x: -0.3, y: 0, angle: 0, aperture: dia, outer: 60 }] : [])];
};
for (const [name, steps] of [['tight', [0, 3]], ['gentle', [0, 4]]]) {
  test('a retro-reflected ' + name + ' focus: the standing wave, the light it scatters and both detectors, against two foci summed as plane waves', async () => {
    // (the reference with the particle driven also by its own light the mirror brings back, as JEKray takes it)
    const C = RETRO.cases[name], Rf = C.s_ret, most = a => Math.max(...a.map(Math.abs));
    await open(retro(C));
    const S = S_of('p');
    assert.equal(S.beams, 2); assert.equal(S.launches, 1);                                                                  // R1
    assert.deepEqual(S.routes, name === 'tight' ? ['traced', 'traced'] : ['beam', 'beam']);
    assert.ok(S.ret && !S.ret.cavity && S.ret.passes < 12 && S.ret.change < 1e-7 && !S.flags.includes('cavity'), 'second scattering converged, no cavity: ' + JSON.stringify(S.ret));   // T4, T7
    const within = (got, ref, big, tol, msg) => assert.ok(Math.abs(got - ref) <= tol * big, msg + ': ' + got + ' against ' + ref + ' (' + (Math.abs(got - ref) / big).toExponential(2) + ' of the largest, allowed ' + tol + ')');
    for (const i of steps) {
      await open(retro(C, { step: i })); const Si = S_of('p'), on = [reading('dF').mw, reading('dB').mw];
      await open(retro(C, { step: i, light: false })); const off = [reading('dF').mw, reading('dB').mw];
      within(Si.I0, Rf.I0[i], most(Rf.I0), 0.03, 'irradiance, step ' + i);                                                    // R2
      within(Si.Psca, Rf.Psca[i], most(Rf.Psca), 0.03, 'scattered power, step ' + i);                                         // R4
      within(Si.Pext, Rf.Pext[i], most(Rf.Pext), 0.03, 'extinction, step ' + i);                                             // R5
      within(on[0] - off[0], Rf.dF_mW[i], most(Rf.dF_mW), 0.03, 'forward detector, step ' + i);                               // R6
      within(on[1] - off[1], Rf.dB_mW[i], most(Rf.dB_mW), 0.03, 'backward detector, step ' + i);
      say('R retro', name, 'step', i, ': I0', (Si.I0 / Rf.I0[i] - 1).toExponential(2), 'dF', ((on[0] - off[0]) / Rf.dF_mW[i] - 1).toExponential(2), 'dB', ((on[1] - off[1]) / Rf.dB_mW[i] - 1).toExponential(2));
    }
    for (const [j, st] of Rf.slope_steps.entries()) {                                                                            // R7
      await open(retro(C, { step: st, y: 1e-5, qpd: true })); const a = [reading('dF'), reading('dB')];
      await open(retro(C, { step: st, y: -1e-5, qpd: true })); const b = [reading('dF'), reading('dB')];
      const sl = q => Math.abs(a[q].qpd.x.mw / a[q].mw - b[q].qpd.x.mw / b[q].mw) / 0.02;
      within(sl(0), Rf.slope_F_per_um[j], most(Rf.slope_F_per_um), 0.05, 'forward slope, step ' + st);
      within(sl(1), Rf.slope_B_per_um[j], most(Rf.slope_B_per_um), 0.05, 'backward slope, step ' + st);
      say('R retro', name, 'slopes at step', st, sl(0).toExponential(4), sl(1).toExponential(4), 'against', Rf.slope_F_per_um[j].toExponential(4), Rf.slope_B_per_um[j].toExponential(4));
    }
  });
}

/* T7: a particle between two mirrors facing each other: its light comes back to it again and again (a cavity), which is not
   modelled: flagged, one pass only, and the warning given; the retro trap (above) is not flagged */
test('a particle inside a cavity is flagged, its returned light taken once', async () => {
  await open([laser({ x: -30, w0: 0.05, z0: 30, pol: 's' }), { id: 'm1', type: 'mirror', name: 'M1', x: -5, y: 0, angle: 0, length: 5, reflect: 90, transmit: 10 },
    particle({ x: 0 }), { id: 'm2', type: 'mirror', name: 'M2', x: 5, y: 0, angle: 180, length: 5, reflect: 90, transmit: 10 }]);
  const S = S_of('p');
  assert.ok(S.flags.includes('cavity') && S.ret && S.ret.cavity && S.ret.passes === 1, JSON.stringify([S.flags, S.ret]));
  assert.ok(S.beams > 2, 'beams on the particle: ' + S.beams);
});

/* U1, U6: second scattering in the dipole array and the single dipole. The 300 nm sphere as a dipole array in the tight retro trap
   against the same sphere by Mie (both with their returned light scattered again), 2 % as the array meets without it; the single
   dipole takes its return too */
test('second scattering: a dipole-array sphere in the retro trap against Mie, and the single dipole', async () => {
  const C = RETRO.cases.tight, rel = (a, b) => Math.abs(a / b - 1);
  for (const st of [0, 3, 7]) {
    await open(retro(C, { step: st })); const M = S_of('p');
    await open(retro(C, { step: st, part: { scatModel: 'dda' } })); const D = S_of('p');
    assert.ok(M.ret && D.ret && D.ret.passes < 12 && D.ret.change < 1e-7, 'both returned: ' + JSON.stringify([M.ret, D.ret]));          // U5
    assert.ok(rel(D.Psca, M.Psca) <= 0.02 && rel(D.Pext, M.Pext) <= 0.02, 'step ' + st + ': ' + [D.Psca, M.Psca, D.Pext, M.Pext]);   // U1
    say('U1 step', st, 'Psca', rel(D.Psca, M.Psca).toExponential(2), 'Pext', rel(D.Pext, M.Pext).toExponential(2), 'passes', D.ret.passes, 'BiCGStab iterations', JSON.stringify(D.ret.iters));
  }
  await open(retro(C, { part: { scatModel: 'rayleigh' } })); const Ry = S_of('p');
  assert.ok(Ry.ret && Ry.ret.passes >= 1 && Ry.ret.change < 1e-7, 'the single dipole returned: ' + JSON.stringify(Ry.ret));          // U6
});
test('a rod inside a cavity is flagged too', async () => {
  await open([laser({ x: -30, w0: 0.05, z0: 30, pol: 's' }), { id: 'm1', type: 'mirror', name: 'M1', x: -5, y: 0, angle: 0, length: 5, reflect: 90, transmit: 10 },
    particle({ x: 0, trapShape: 'cylinder', trapR: 100, trapLen: 1000, angle: 90 }), { id: 'm2', type: 'mirror', name: 'M2', x: 5, y: 0, angle: 180, length: 5, reflect: 90, transmit: 10 }]);
  const S = S_of('p');
  assert.ok(S.model === 'dda' && S.flags.includes('cavity') && S.ret && S.ret.passes === 1, JSON.stringify([S.model, S.flags, S.ret]));   // U7
});

/* U2-U4: the silica rod (200 nm by 1 um, its axis across the beam in the plane) in the retro trap, as a dipole array with second
   scattering, against the script's own dipole array (ref/scatter-retro-rod.json) */
const RETROROD = JSON.parse(readFileSync(new URL('../../../validation/ref/scatter-retro-rod.json', import.meta.url), 'utf8'));
const ROD = { trapShape: 'cylinder', trapR: 100, trapLen: 1000, angle: 90 };
for (const [name, steps] of [['tight', [0, 3]], ['gentle', [0, 4]]]) {
  test('a rod in a retro-reflected ' + name + ' focus, second scattering by the dipole array, against an independent dipole array', async () => {
    const C = RETRO.cases[name], Rf = RETROROD.cases[name].s_ret, most = a => Math.max(...a.map(Math.abs));
    const within = (got, ref, big, tol, msg) => assert.ok(Math.abs(got - ref) <= tol * big, msg + ': ' + got + ' against ' + ref + ' (' + (Math.abs(got - ref) / big).toExponential(2) + ' of the largest, allowed ' + tol + ')');
    for (const i of steps) {
      await open(retro(C, { step: i, part: ROD })); const S = S_of('p'), on = [reading('dF').mw, reading('dB').mw];
      assert.equal(S.model, 'dda'); assert.ok(S.ret && S.ret.passes < 12 && S.ret.change < 1e-7, JSON.stringify(S.ret));            // U5
      await open(retro(C, { step: i, light: false, part: ROD })); const off = [reading('dF').mw, reading('dB').mw];
      within(S.Psca, Rf.Psca[i], most(Rf.Psca), 0.03, 'scattered power, step ' + i);                                               // U2
      within(S.Pext, Rf.Pext[i], most(Rf.Pext), 0.03, 'extinction, step ' + i);
      within(on[0] - off[0], Rf.dF_mW[i], most(Rf.dF_mW), 0.03, 'forward detector, step ' + i);                                    // U3
      within(on[1] - off[1], Rf.dB_mW[i], most(Rf.dB_mW), 0.03, 'backward detector, step ' + i);
      say('U rod', name, 'step', i, 'Psca', ((S.Psca - Rf.Psca[i]) / most(Rf.Psca)).toExponential(2), 'Pext', ((S.Pext - Rf.Pext[i]) / most(Rf.Pext)).toExponential(2), 'passes', S.ret.passes, 'iterations', JSON.stringify(S.ret.iters));
    }
    for (const [j, st] of Rf.slope_steps.entries()) {                                                                              // U4
      await open(retro(C, { step: st, y: 1e-5, part: ROD, qpd: true })); const a = [reading('dF'), reading('dB')];
      await open(retro(C, { step: st, y: -1e-5, part: ROD, qpd: true })); const b = [reading('dF'), reading('dB')];
      const sl = q => Math.abs(a[q].qpd.x.mw / a[q].mw - b[q].qpd.x.mw / b[q].mw) / 0.02;
      within(sl(0), Rf.slope_F_per_um[j], most(Rf.slope_F_per_um), 0.05, 'forward slope, step ' + st);
      within(sl(1), Rf.slope_B_per_um[j], most(Rf.slope_B_per_um), 0.05, 'backward slope, step ' + st);
      say('U rod', name, 'slopes at step', st, sl(0).toExponential(4), sl(1).toExponential(4), 'against', Rf.slope_F_per_um[j].toExponential(4), Rf.slope_B_per_um[j].toExponential(4));
    }
  });
}

/* An amplified Photodetector's housing is seven plates that each catch some of the scattered light. They were listed as
   seven rows under the detector's own name, so a row found by that name (the first, the housing's front) read about 20
   times the share on the diode: the validation page's scatter-energy case read 0.0235 against 0.0011. The housing is
   one row of its own, named for it, and the detector's row is its diode, the same share as the bare photodiode's. */
test('a housed photodetector: its housing is one row of its own, and the detector’s row is its diode', async () => {
  await open([laser(), particle(), det({ diode: false })]);
  const rows = TR.lastTrace.scat.parts.p.rows, mine = rows.filter(r => r.name === 'Detector'), housing = rows.filter(r => r.of === 'det');
  assert.equal(mine.length, 1, 'one row under the detector’s name: ' + rows.map(r => r.name).join(', '));
  assert.equal(housing.length, 1, 'one row for its housing');
  assert.equal(housing[0].name, 'Detector\u2019s housing');
  assert.ok(housing[0].P > mine[0].P, 'the housing round a 10 mm diode catches more than the diode');
  const housed = mine[0].share;
  await open([laser(), particle(), det()]);
  near(housed, rowOf('det').share, 1e-9, 'the diode’s share, housed or bare');
  say('housed photodetector: diode share', housed, ', housing', housing[0].share);
});

/* Where the light does not hold the particle, the search for a trap ends far down the beam: the light it is in, and what it
   scatters, are read where the particle is, not there. Closed forms: 2P/(pi w^2) on the axis of the beam, and the
   scattering cross-section times it. */
test('no trap: the Trap tab\u2019s light and scattering are the particle\u2019s own place\u2019s', async () => {
  const SS = await import('../../src/engines/screen-stats.js');
  const collimated = laser({ wavelength: 1064, power: 1, w0: 2, x: -60, z0: 0 });
  for (const [name, o, off] of [['on the axis', {}, 0], ['moved 1 mm across by its offset', { scatDx: 1000 }, 1]]) {
    await open([collimated, particle({ x: -25, trapR: 100, ...o })]);
    const el = getEl('p'), S = SC.scatterNow(el), T = SS.trapReport(el, SC.particleTrapNow(el));
    assert.equal(T.trap, false);
    const I = 2 * 1e-3 / (Math.PI * 4e-6) * Math.exp(-2 * off * off / 4);                       // W/m^2 (w is w0: 35 mm of an 11.8 m Rayleigh range)
    near(T.I, I, 2e-3, 'irradiance ' + name);
    near(T.I, S.I0, 2e-3, 'against the Scattering tab, ' + name);
    near(T.Psc, S.Psca, 1e-6, 'scattered power, ' + name);
    near(T.Fscat, T.Psc * (1 - S.g) / 299792458, 1e-6, 'one beam\u2019s radiation pressure, ' + name);
    say(name, T.I, S.I0, T.Psc, S.Psca);
  }
});
/* The closed form: a small sphere scatters as the sixth power of its diameter */
test('a particle\u2019s diameter is a setting that can be scanned, and its scattered power a measure: d to the sixth', async () => {
  const O = await import('../../src/ui/optimise.js'), P = await import('../../src/state/params.js');
  for (const scatLight of [true, false]) {
    await open([laser(), particle({ trapR: 10, scatLight, sweeps: { trapD: { min: 10, max: 40, freq: 0.5, phase: 0, wave: 'sine' } } })]);
    const el = getEl('p');
    assert.ok(O.measurable().includes(el));
    assert.equal(P.getPath(el, 'trapD'), 20); assert.ok(el.sweeps.trapD, 'its sweep is kept as the file opens');
    const p = O.scanSweep(el, 'trapD', el, 'psca', 3).map(q => q.raw);
    near(p[1] / p[0], (25 / 10) ** 6, 2e-3); near(p[2] / p[0], 4 ** 6, 5e-3);
    assert.equal(el.trapR, 10, 'and it is put back');
    const S = SC.scatterNow(el, { trap: false }); near(O.metricRaw(el, 'psca'), S.Psca * 1e9, 1e-12);
    P.setParam(el, 'trapD', 0.1); assert.equal(el.trapR, 1);
  }
});
test('the beams at a particle are named for what they are: one unpolarised source\u2019s halves are not separate lasers', async () => {
  const { beamsSaid } = await import('../../src/ui/scatter.js'), SS = await import('../../src/engines/screen-stats.js');
  const back = laser({ id: 'l2', name: 'Laser 2', x: 40, angle: 180, z0: 40 });
  for (const [els, want] of [[[laser()], /^one beam$/], [[laser({ pol: 'unpolarised' })], /^2 beams, the s and p halves of one unpolarised source/], [[laser(), back], /^2 beams, from separate lasers$/],
    [[laser({ pol: 'unpolarised' }), back], /^3 beams, from 2 lasers, an unpolarised one/]]) {
    await open([...els, particle({ x: 0 })]);
    const el = getEl('p'), S = SC.scatterNow(el), T = SS.trapReport(el, SC.particleTrapNow(el));
    assert.match(beamsSaid(S), want); assert.match(beamsSaid(T), want);
  }
});

/* SP-92: a trapped 500 nm sphere was said to scatter 53.2 mW, by Rayleigh's formula, where the Scattering tab beside it said 33.4.
   The cross-sections below are of a script of its own (scipy's spherical Bessel functions in Bohren and Huffman's coefficients, the
   scattered power and its mean cosine by integrating the pattern over the sphere; n 1.449631 at 1064 nm, in vacuum), m^2 */
test('a sphere\u2019s scattered power and radiation pressure in a trap are Mie theory\u2019s for its size, and its place rests on that pressure', async () => {
  const SS = await import('../../src/engines/screen-stats.js'), { sphereAlpha } = await import('../../src/core/traps.js');
  const want = { 75: [1.3097782e-16, 1.2605646e-16], 250: [1.1347584e-13, 6.053415e-14], 400: [9.6528646e-13, 3.2714997e-13] };
  for (const [a, [Csca, Cpr]] of Object.entries(want)) {
    await open([laser({ wavelength: 1064, power: 200, w0: 1.5, x: -30, z0: 0 }), ideal('L', 0, 0, 0, 2, 5.333), particle({ x: 2, trapR: +a })]);
    const el = getEl('p'), raw = SC.particleTrapNow(el), T = SS.trapReport(el, raw);
    assert.equal(T.trap, +a === 75, a + ' nm: the larger two are pushed out');
    near(T.Psc, Csca * T.I, 1e-5, a + ' nm: scattered power'); near(T.Fscat, Cpr * T.I / 299792458, 1e-5, a + ' nm: radiation pressure');
    // the dipole's push in a plane wave of that light, k im |E|^2 / 2, is the pressure read
    near(raw.alpha[1] * 2 * Math.PI / 1064e-9 * (T.trap ? raw.E2 : raw.E2at) / 2, T.Fscat, 1e-9, a + ' nm: the push the trap was solved with');
    if (!T.trap) continue;
    near(T.Psc, sphereAlpha('Fused silica', 75, 1064, 1).sigma * T.I, 2e-3, 'a small sphere: Rayleigh\u2019s formula');
    near(T.apart, Math.hypot(T.dx, T.dy, T.dz), 1e-9, 'the part is at the focus: the trap is that far from it');
    say(a, 'mW', T.Psc * 1e3, 'fN', T.Fscat * 1e15, 'dz um', T.dz * 1e3, 'f', T.fx, T.fy, T.fz, SC.scatterNow(el).Psca * 1e3);
  }
  // the particle moved off the trap: the same trap, and how far away it is
  await open([laser({ wavelength: 1064, power: 200, w0: 1.5, x: -30, z0: 0 }), ideal('L', 0, 0, 0, 2, 5.333), particle({ x: 2, y: 0.0005, trapR: 75 })]);
  const el = getEl('p'), T = SS.trapReport(el, SC.particleTrapNow(el));
  near(T.apart, Math.hypot(0.0005, T.dz), 1e-3, 'half a micron off');
});
/* SP-220: a density or a temperature typed in the Trap tab traced the bench and solved the particle's scattering and its trap
   again, 7.5 s with the readout empty, though no light depends on either. The trap's figures are to be what a solution with the
   new values gives, to the last digit; in air the temperature sets the index, so there the light is worked out again. */
test('a particle\u2019s density, and out of air its temperature and pressure, change its trap\u2019s figures and none of its light', async () => {
  const SS = await import('../../src/engines/screen-stats.js'), TR = await import('../../src/engines/trace.js');
  const bench = o => [laser({ wavelength: 1064, power: 200, w0: 1.5, x: -30, z0: 0 }), ideal('L', 0, 0, 0, 2, 5.333), particle({ x: 2, trapR: 75, ...o })];
  const fresh = async o => { await open(bench(o)); const el = getEl('p'); return SS.trapReport(el, SC.particleTrapNow(el)); };
  for (const med of ['vacuum', 'bench', 'water']) {
    const want = await fresh({ trapMed: med, trapRho: 1050, trapT: 400, trapP: 5 }), was = await fresh({ trapMed: med });
    const el = getEl('p'), key = SC.scatterPrep(el).key, n = TR.traceCount;
    Object.assign(el, { trapRho: 1050, trapT: 400, trapP: 5 }); TR.traceScene();
    assert.equal(TR.traceCount, n, med + ': not traced again');
    assert.equal(SC.scatterPrep(el).key, key, med + ': the answer kept is still this particle\u2019s');
    const got = SS.trapReport(el, SC.particleTrapNow(el));
    assert.deepEqual(got, want, med); assert.notEqual(got.mass, was.mass);
    if (got.trap) { near(got.fx / was.fx, Math.sqrt(want.mass ? was.mass / want.mass : 0), 1e-12, 'as one over the root of the mass'); near(got.kT / was.kT, el.trapT === 400 ? 295 / 400 : 0, 1e-12, 'the depth in kT'); }
  }
  assert.equal((await fresh({ trapMed: 'vacuum' })).trap, true, 'held, in vacuum');
  await open(bench({ trapMed: 'air' }));
  const el = getEl('p'), key = SC.scatterPrep(el).key;
  el.trapRho = 1050; assert.equal(SC.scatterPrep(el).key, key, 'in air: the density changes no light');
  el.trapT = 400; assert.notEqual(SC.scatterPrep(el).key, key, 'in air: the temperature is in the index');
});
