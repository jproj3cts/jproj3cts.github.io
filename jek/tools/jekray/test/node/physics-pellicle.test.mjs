/* A pellicle (core/pellicle.js: a thin sheet's two faces interfering, as a stack of one layer in air) and a beam sampler (a wedged
   window, bare in front and coated behind, parts/prism.js), against the sheet's and Fresnel's closed forms and Snell's law. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl, makeElement } = await import('../../src/state/elements.js');
const TR = await import('../../src/engines/trace.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js');
const { filmAmps } = await import('../../src/core/pellicle.js');
const { filmCoef } = await import('../../src/core/rf.js');
const { refIndex } = await import('../../src/core/glass.js');
let n = 0;
const open = (elements, light = 'gauss', o = {}) => {
  loadProject({ format: 'jekray', version: 1, name: 'p' + n++, minPower: 1e-4, light: { rays: light === 'rays', envelope: light !== 'rays', field: light === 'field' }, elements, fibres: [], ...o });
  TR.setLastTraceKey(null); TR.traceScene();
};
const near = (a, b, tol, why) => assert.ok(Math.abs(a - b) <= tol, (why || '') + ': ' + a + ' for ' + b);
const mw = id => detectorReading(getEl(id)).mw;
const las = o => ({ id: 'L', type: 'source', name: 'L', x: -60, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 0.5, width: 1, pol: 's', ...o });
const pd = (id, x, y, angle, o) => ({ id, type: 'detector', name: id, x, y, angle, diode: true, length: 10, dark: 0, ...o });
const pel = o => ({ id: 'P', type: 'mirror', name: 'P', x: 0, y: 0, angle: 135, length: 25.4, film: { n: 1.5, um: 2 }, ...o });
const two = [pd('T', 80, 0, 180), pd('R', 0, 80, 270)];       // (angle 135: a beam along +x is turned to +y)

for (const light of ['rays', 'gauss', 'field']) for (const pol of ['s', 'p']) test('a pellicle reflects and passes as a thin sheet\u2019s two faces make it: ' + light + ', ' + pol, () => {
  for (const [um, nm] of [[2, 633], [2, 700], [2.13, 532]]) {
    open([las({ pol, wavelength: nm }), pel({ film: { n: 1.5, um } }), ...two], light);
    const F = filmCoef({ n: 1.5, t: um / 1000 }, nm, Math.SQRT1_2), R = pol === 's' ? F.Rs : F.Rp;
    near(mw('R'), R, 1e-3, 'reflected, ' + um + ' \u00b5m at ' + nm); near(mw('R') + mw('T'), 1, 2e-3, 'nothing lost');
  }
});
test('its amplitudes are a sheet\u2019s at its middle: lossless, a quarter wave apart, the same from either side', () => {
  for (const nm of [400, 633, 1550]) for (const ci of [1, 0.7, 0.3]) for (const um of [0.2, 2, 5.3]) {
    const F = filmAmps({ n: 1.5, um }, ci, nm);
    for (const [r, t] of [[F.rs, F.ts], [F.rp, F.tp]]) { near(r[0] ** 2 + r[1] ** 2 + t[0] ** 2 + t[1] ** 2, 1, 1e-9, 'power'); near(r[0] * t[0] + r[1] * t[1], 0, 1e-9, 'quadrature'); }
  }
  // (a sheet of nothing passes the light as air would)
  const N = filmAmps({ n: 1, um: 2 }, 0.8, 633); near(N.ts[0], 1, 1e-9); near(N.ts[1], 0, 1e-9); near(N.rs[0], 0, 1e-9);
});
test('light that misses the membrane stops on its ring', () => {
  open([las({ y: 10.5 }), pel(), ...two]);
  near(mw('T'), 0, 1e-6, 'past it'); near(mw('R'), 0, 1e-6, 'off it');
});
test('a Mach\u2013Zehnder of two pellicles loses nothing between its two outputs, and they swing against each other', () => {
  const mz = d => { const e = d / Math.SQRT2; return [las(), pel({ id: 'A', angle: 135 }), { id: 'm1', type: 'mirror', name: 'm1', x: 60, y: 0, angle: 135, length: 25 }, { id: 'm2', type: 'mirror', name: 'm2', x: -e, y: 60 + e, angle: -45, length: 25 },
    pel({ id: 'C', x: 60, y: 60, angle: 135 }), pd('X', 140, 60, 180), pd('Y', 60, 140, 270)]; };
  const S = []; for (let k = 0; k < 8; k++) { open(mz(k / 8 * 633e-6 / Math.SQRT2)); near(mw('X') + mw('Y'), 1, 3e-3, 'both'); S.push(mw('Y')); }
  const R = filmCoef({ n: 1.5, t: 0.002 }, 633, Math.SQRT1_2).Rs; near(Math.max(...S) - Math.min(...S), 4 * R * (1 - R), 0.02, 'the fringe');
});

const samp = o => ({ id: 'S', type: 'prism', name: 'S', x: 0, y: 0, angle: 135, shape: 'window', sampler: true, size: 25.4, thickness: 5, wedge: 0.5, material: { glass: 'Fused silica' }, coat: { mode: 'bare' }, coatBack: { mode: 'ar', R: 0.5 }, ...o });
const fresnel = pol => { const g = refIndex({ glass: 'Fused silica' }, 633), c = Math.SQRT1_2, ct = Math.sqrt(1 - 0.5 / g / g); return pol === 's' ? ((c - g * ct) / (c + g * ct)) ** 2 : ((g * c - ct) / (g * c + ct)) ** 2; };
// (its front face stands half the thickness before its middle)
const F0 = 2.5 * Math.SQRT2, near1 = [pd('T', 100, 0, 180, { length: 12 }), pd('R', -F0, 80, 270, { length: 2 })];
for (const light of ['rays', 'gauss', 'field']) for (const pol of ['s', 'p']) test('a beam sampler takes off its front face\u2019s Fresnel reflection, with weak reflections not followed: ' + light + ', ' + pol, () => {
  open([las({ pol, w0: 0.3, width: 0.6 }), samp(), ...near1], light, { ghosts: false });
  const R = fresnel(pol); near(mw('R'), R, 2e-4, 'sampled'); near(mw('T'), (1 - R) * 0.995, 3e-3, 'passed');
});
test('its wedge turns the light passed as Snell\u2019s law has it, and sends its back face\u2019s reflection another way', () => {
  open([las(), samp(), ...near1], 'gauss', { ghosts: true, minPower: 1e-6 });
  const g = refIndex({ glass: 'Fused silica' }, 633), w = 0.5 * Math.PI / 180, B = TR.lastTrace.beams;
  // through: refracted in at 45 degrees, out at the inner angle changed by the wedge
  const inn = Math.asin(Math.SQRT1_2 / g), T = B.find(b => b.endEl === 'T'), turned = Math.abs(Math.atan2(T.dy, T.dx));
  const out = [1, -1].map(s => Math.abs(Math.asin(g * Math.sin(inn + s * w)) - s * w - Math.PI / 4));
  assert.ok(out.some(v => Math.abs(v - turned) < 1e-6), 'turned ' + turned + ' for ' + out);
  const up = B.filter(b => b.endEl !== 'S' && b.dy > 0.9).map(b => Math.atan2(b.dy, b.dx) - Math.PI / 2), main = up.filter(a => Math.abs(a) < 1e-9), ghost = up.filter(a => Math.abs(a) > 1e-3);
  assert.ok(main.length && ghost.length, 'the two reflections part: ' + up);
  const back = [1, -1].map(s => Math.abs(Math.asin(g * Math.sin(inn + 2 * s * w)) - Math.PI / 4));
  assert.ok(ghost.some(a => back.some(v => Math.abs(v - Math.abs(a)) < 1e-6)), 'the ghost at ' + ghost + ' for ' + back);
});
test('without a wedge or a back coating a window is as it was; the parts of the picker are what they say', () => {
  open([samp({ wedge: undefined, coatBack: undefined, sampler: undefined }), { ...pel({ film: { n: 1.73, t: 0.1 } }) }]);
  const w = getEl('S'); assert.ok(!('wedge' in w) && !('coatBack' in w) && !('sampler' in w)); assert.deepEqual(getEl('P').film, { n: 1.73, t: 0.1 });
  const s = makeElement('sampler', 0, 0), p = makeElement('pellicle', 0, 0);
  assert.equal(s.type + s.shape + s.sampler + s.wedge, 'prismwindowtrue0.5'); assert.deepEqual(p.film, { n: 1.5, um: 2 }); assert.ok(!p.coat);
});
