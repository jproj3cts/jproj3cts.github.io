/* Polarisation in the diffracted field at a face tipped out of the bench's plane: the plane of incidence is turned there from the beam's own
   axes, so s and p mix. Held against the thin sheet's closed form with the turn worked out by hand, and against rays, which follow each
   ray's own s and p. And where a polarisation set across the bench points in a focus and at a particle: p is along d × s, the beam's right. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine, openBench } from '../../headless.mjs';
const E = await engine();
const { filmCoef } = await import('../../src/core/rf.js');
const { popScreenPrep } = await import('../../src/engines/diffraction.js');
const { popRun } = await import('../../src/engines/beam-tree.js');
const { vfAt, vfPupil } = await import('../../src/engines/vector-focus.js');
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, why + ': ' + a + ' for ' + b), deg = Math.PI / 180;
const las = o => ({ id: 'L', type: 'source', name: 'L', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 0.5, width: 1, rays: 3, popN: 256, ...o });
const pd = { id: 'T', type: 'detector', name: 'T', x: 80, y: 0, angle: 180, length: 20 };
const bench = (light, elements) => openBench({ format: 'jekray', version: 1, name: 't', minPower: 1e-4, light: { rays: light === 'rays', envelope: light === 'gauss', field: light === 'field' }, elements });
const through = async (light, source, parts) => { const B = await bench(light, [las(source), ...parts, pd]); B.trace(); return E.FF.detectorReading(E.EL.getEl('T')).mw; };
const film = tip => ({ id: 'P', type: 'mirror', name: 'P', x: 0, y: 0, angle: 135, length: 40, film: { n: 1.5, um: 2 }, tip });
const plate = tip => ({ id: 'P', type: 'prism', name: 'P', shape: 'window', x: 0, y: 0, angle: 135, size: 40, thickness: 3, material: { glass: 'custom', n: 1.5 }, tip });

test('a tipped pellicle in the field passes what a thin sheet does, its s and p turned from the beam’s', async () => {
  for (const tip of [0, 10, 20]) {
    const c = Math.SQRT1_2 * Math.cos(tip * deg), F = filmCoef({ n: 1.5, t: 0.002 }, 633, c);
    const co = c * c / (c * c + Math.sin(tip * deg) ** 2);              // the cosine squared of the turn: s is along d × n
    for (const light of ['gauss', 'field']) {
      near(await through(light, { pol: 's' }, [film(tip)]), 1 - F.Rs * co - F.Rp * (1 - co), 1e-4, light + ', s, tipped ' + tip);
      near(await through(light, { pol: 'p' }, [film(tip)]), 1 - F.Rp * co - F.Rs * (1 - co), 1e-4, light + ', p, tipped ' + tip);
    }
  }
});
test('and a tipped glass plate, whose faces shear the beam as well, what rays have it pass', async () => {
  for (const tip of [10, 20]) for (const o of [{ pol: 's' }, { pol: 'p' }, { pol: 'linear', polAngle: 30 }, { pol: 'linear', polAngle: -30 }])
    near(await through('field', o, [plate(tip)]), await through('rays', o, [plate(tip)]), 1e-4, JSON.stringify(o) + ' tipped ' + tip);
});
test('the polarisation it leaves with is the rays’ too: read through a polariser at 45°', async () => {
  const pol = { id: 'A', type: 'polariser', name: 'A', x: 50, y: 0, angle: 0, length: 20, axis: 45 };
  for (const a of [30, -30]) near(await through('field', { pol: 'linear', polAngle: a }, [film(20), pol]), await through('rays', { pol: 'linear', polAngle: a }, [film(20), pol]), 1e-4, 'set to ' + a);
});
test('a linear polarisation set at an angle points the same way in a vector focus: along s and d × s', async () => {
  for (const popModel of ['auto', '2d']) for (const fold of [false, true]) {
    // (folded by a mirror first: p’s sign is turned over there, and its direction with it)
    const f = 20, at = fold ? [0, 60, 270] : [60, 0, 180];
    const B = await bench('field', [las({ w0: 3, width: 6, pol: 'linear', polAngle: 30, popModel }), ...(fold ? [{ type: 'mirror', name: 'M', x: 0, y: 0, angle: 135, length: 25, reflect: 100 }] : []),
      { type: 'mask', name: 'K', x: fold ? 0 : 40, y: fold ? 40 : 0, angle: fold ? 90 : 0, length: 25, amp: '1', delay: '-(sqrt(r^2+' + f * f + ')-' + f + ')/lambda', preset: 'custom' },
      { type: 'screen', name: 'F', id: 'F', x: at[0], y: at[1], angle: at[2], length: 10, vectorFocus: 'on' }]);
    B.trace();
    const job = popScreenPrep(E.EL.getEl('F')), R = popRun(E.TRACE.lastTrace.beams, job.srcs, { keep: job.keep }), sg = R.segs.find(s => s.b.endEl === 'F'), b = sg.b;
    const P = vfPupil(sg, R), e = vfAt(P, 0, 0, P.Rf), [S, Pv] = E.TRACE.polFrame([b.dx, b.dy, 0], b.par ? -1 : 1), left = [-b.dy, b.dx];
    // across the bench and up, of the field there against the tracer’s own vector (one common phase between them)
    const want = [(b.J[0] * S[0] + b.J[2] * Pv[0]) * left[0] + (b.J[0] * S[1] + b.J[2] * Pv[1]) * left[1], b.J[0] * S[2] + b.J[2] * Pv[2]];
    const got = (e[0] * e[2] + e[1] * e[3]) / (e[2] * e[2] + e[3] * e[3]);
    near(got, want[0] / want[1], 0.02, popModel + (fold ? ', folded' : ''));
  }
});
