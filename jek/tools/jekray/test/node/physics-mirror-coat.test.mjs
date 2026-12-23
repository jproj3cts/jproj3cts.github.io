/* A mirror's coating against what it must do. A protected metal is a metal film (its measured index, core/metals.js)
   under silica: its reflectance by wavelength must sit where makers' specifications put that kind of mirror, and on a
   bench the light a mirror sends on must be what its layers reflect for that polarisation at that angle. s and p must
   differ at 45 degrees and come together square on, as for any metal; light from behind a metal mirror is absorbed;
   a dielectric mirror loses nothing, so what it does not reflect passes; a mirror set by hand is unchanged. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, makeElement } = await import('../../src/state/elements.js');
const ST = await import('../../src/state/project.js');
const TRACE = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { protectedCoat, coatPreset } = await import('../../../shared/core/coatings.js');
const { mirrorCoatAmps, mirrorRT } = await import('../../src/core/mirror-coat.js');
const { cabs2 } = await import('../../../shared/core/numeric.js');

const load = elements => { loadProject({ format: 'jekray', version: 1, name: 'coat', elements, minPower: 1e-9 }); TRACE.setLastTraceKey(null); TRACE.traceScene(); return TRACE.lastTrace; };
const byId = id => ST.project.elements.find(e => e.id === id);
const R = (coat, nm, ci = 1) => { const F = mirrorCoatAmps(coat, ci, nm, false); return { s: cabs2(F.rs), p: cabs2(F.rp), ts: cabs2(F.ts), tp: cabs2(F.tp), F }; };
const avg = (coat, lo, hi) => { let a = 0, n = 0; for (let nm = lo; nm <= hi; nm += 10) { a += R(coat, nm).s; n++; } return a / n; };
const Ag = protectedCoat('Ag'), Al = protectedCoat('Al'), Au = protectedCoat('Au');

test('protected metals reflect as makers specify that kind of mirror', () => {
  // averaged over their usual bands: silver above 97.5% (450 nm to 2 um), aluminium above 90% (450 nm to 2 um), gold above 96% (0.8 to 2 um)
  assert.ok(avg(Ag, 450, 1930) > 0.975, String(avg(Ag, 450, 1930)));
  assert.ok(avg(Al, 450, 1930) > 0.90, String(avg(Al, 450, 1930)));
  assert.ok(avg(Au, 800, 1930) > 0.96, String(avg(Au, 800, 1930)));
  // their colours: gold poor in the blue, aluminium's dip near 850 nm, silver's fall towards the ultraviolet
  assert.ok(R(Au, 450).s < 0.5 && R(Au, 700).s > 0.9);
  assert.ok(R(Al, 850).s < R(Al, 600).s && R(Al, 850).s < R(Al, 1200).s);
  assert.ok(R(Ag, 400).s < R(Ag, 600).s);
  // a metal film 150 nm thick passes a ten-thousandth or less (gold the most), which the bench does not follow
  for (const c of [Ag, Al, Au]) assert.ok(R(c, 633).ts < 1e-3, String(R(c, 633).ts));
});

test('a metal mirror at 45 degrees: s and p reflect differently and are shifted in phase; square on they agree', () => {
  const sq = R(Ag, 633, 1), o = R(Ag, 633, Math.SQRT1_2);
  assert.ok(Math.abs(sq.s - sq.p) < 1e-12 && Math.abs(Math.atan2(sq.F.rs[1], sq.F.rs[0]) - Math.atan2(sq.F.rp[1], sq.F.rp[0])) < 1e-9);
  assert.ok(o.s > o.p + 0.003, o.s + ' ' + o.p);
  const dph = Math.atan2(o.F.rs[1], o.F.rs[0]) - Math.atan2(o.F.rp[1], o.F.rp[0]);
  assert.ok(Math.abs(Math.sin(dph)) > 0.02, 'retardance ' + dph);
});

const laser = (pol, o = {}) => Object.assign({ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 633, gauss: true, w0: 0.5, z0: 0, rays: 1, power: 1, pol }, o);
const det = o => Object.assign({ type: 'detector', id: 'D', name: 'D', x: 100, y: 80, angle: -90, length: 10 }, o);

test('on a bench: a new mirror folds a beam with what its layers reflect for that polarisation', () => {
  const m = Object.assign(makeElement('mirror', 100, 0), { id: 'M' });
  assert.equal(m.coat.label, 'Protected silver');
  for (const pol of ['s', 'p']) {
    load([laser(pol), Object.assign({}, m), det()]);
    const want = R(byId('M').coat, 633, Math.SQRT1_2)[pol];
    const got = detectorReading(byId('D')).mw;
    assert.ok(Math.abs(got - want) < 2e-3 * want, pol + ': ' + got + ' against ' + want);
  }
});

test('light from behind a metal mirror is absorbed; a dielectric mirror loses nothing', () => {
  const back = Object.assign(makeElement('mirror', 100, 0), { id: 'M', angle: 180 + 135 });
  const T = load([laser('s'), back, det(), det({ id: 'D2', name: 'D2', x: 200, y: 0, angle: 180 })]);
  assert.equal(detectorReading(byId('D')).mw, 0);
  assert.equal(detectorReading(byId('D2')).mw, 0);
  const hr = { mode: 'stack', design: 1064, layers: coatPreset('hr', 1064) };
  for (const nm of [633, 1064]) { const q = mirrorRT({ type: 'mirror', coat: ST.normCoat(hr), reflect: 100 }, nm); assert.ok(Math.abs(q.R + q.T - 1) < 1e-9, nm + ': ' + (q.R + q.T)); }
  assert.ok(mirrorRT({ type: 'mirror', coat: ST.normCoat(hr) }, 1064).R > 0.98);   // (six pairs of 2.10 and 1.46: 98.3%)
  // on the bench: at its design wavelength it folds the beam, and what passes reaches the detector behind it
  const D = Object.assign(makeElement('mirror', 100, 0), { id: 'M', coat: ST.normCoat(hr) });
  load([laser('s', { wavelength: 1064 }), D, det(), det({ id: 'D2', name: 'D2', x: 200, y: 0, angle: 180 })]);
  const a = R(ST.normCoat(hr), 1064, Math.SQRT1_2), r = detectorReading(byId('D')).mw, t = detectorReading(byId('D2')).mw;
  assert.ok(Math.abs(r - a.s) < 2e-3 && Math.abs(t - a.ts) < 2e-3 && Math.abs(r + t - 1) < 3e-3, r + ' ' + t);
});

test('a mirror set by hand is as it was: its reflectance at every wavelength, and a file without a coating loads so', () => {
  load([laser('s'), { type: 'mirror', id: 'M', name: 'M', x: 100, y: 0, angle: 135, length: 25.4 }, det()]);
  assert.equal(byId('M').coat, undefined);
  assert.ok(Math.abs(detectorReading(byId('D')).mw - 1) < 1e-3, String(detectorReading(byId('D')).mw));
  load([laser('s'), { type: 'mirror', id: 'M', name: 'M', x: 100, y: 0, angle: 135, length: 25.4, reflect: 90 }, det()]);
  assert.ok(Math.abs(detectorReading(byId('D')).mw - 0.9) < 1e-3);
  // a chirped mirror is a dielectric set by hand; the other kinds start protected silver
  assert.equal(makeElement('chirped', 0, 0).coat, undefined);
  for (const k of ['spherical', 'parabolic', 'steering', 'retro']) assert.equal(makeElement(k, 0, 0).coat.label, 'Protected silver', k);
});

test('a lens face coated with a metal is the same protected metal as a mirror part, met from whichever side the light is on', async () => {
  const { faceAmps } = await import('../../../shared/core/face-pol.js');
  const { mirrorR } = await import('../../../shared/core/coatings.js');
  for (const m of ['Ag', 'Al', 'Au']) for (const [nm, ci] of [[633, 1], [532, Math.SQRT1_2], [1064, 0.9]]) {
    const face = faceAmps({ coat: ST.normCoat({ mode: 'mirror', metal: m }) }, 1, 1.5168, ci, nm), part = mirrorCoatAmps(protectedCoat(m), ci, nm, false);
    for (const k of ['rs', 'rp']) assert.ok(Math.abs(face[k][0] - part[k][0]) < 1e-6 && Math.abs(face[k][1] - part[k][1]) < 1e-6, m + ' ' + nm + ' ' + k);
    assert.ok(face.tir && cabs2(face.ts) === 0);
  }
  // its reflectance square on is the table the panel shows
  assert.ok(Math.abs(mirrorR({ metal: 'Ag' }, 633) - cabs2(faceAmps({ coat: { mode: 'mirror', metal: 'Ag' } }, 1, 1.52, 1, 633).rs)) < 1e-9);
  // from inside the glass (a back-silvered face) the light meets the metal itself: silver against glass reflects less than against air
  const inG = cabs2(faceAmps({ coat: { mode: 'mirror', metal: 'Ag' } }, 1.5168, 1, 1, 633).rs), inA = cabs2(faceAmps({ coat: { mode: 'mirror', metal: 'Ag' } }, 1, 1.5168, 1, 633).rs);
  assert.ok(inG > 0.95 && inG < inA, inG + ' ' + inA);
  // an ideal one still reflects all of it
  assert.equal(cabs2(faceAmps({ coat: { mode: 'mirror', metal: 'ideal' } }, 1, 1.5, 0.5, 633).rs), 1);
});
