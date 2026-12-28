/* Light of two colours on one photodiode: each makes photocurrent at its own responsivity, so what each carries comes out at
   that, whatever the other does. A modulator at a bias of 90° on a sine of A volts lets (1 − sin(π A sin Ωt / Vπ)) / 2 of its
   light through: a tone of J1(π A / Vπ) at Ω, and a mean of a half. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC, shownReading, shownNet } = await import('../../src/engines/elec.js');
const { detectorReading } = await import('../../src/engines/fibre-face.js'), { responsivity } = await import('../../src/core/rf.js'), { pdSignal, pdSignalAll } = await import('../../src/engines/detector.js');
const Jn = (n, x) => { let s = 0; for (let i = 0; i < 2000; i++) { const a = Math.PI * (i + 0.5) / 2000; s += Math.cos(n * a - x * Math.sin(a)) / 2000; } return s; };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), what + ': ' + a + ', not ' + b);
const by = id => E.ST.project.elements.find(e => e.id === id), amp = (S, f) => { const t = S.tones.find(q => Math.abs(q.f - f) < 1e-3); return !t ? 0 : t.V === undefined ? Math.hypot(t.re, t.im) : t.V; };
const RED = 633, GREEN = 532, PR = 1, PG = 0.7, A = 1, B1 = Jn(1, Math.PI * A / 5);
/* a red beam and a green one, each through its own modulator, side by side onto one silicon photodiode */
function bench({ light = 'envelope', det = {}, own = null, green = true, wired = true } = {}) {
  const beam = (id, nm, y, power, f) => [{ id: 'L' + id, type: 'source', name: 'L' + id, x: -100, y, angle: 0, wavelength: nm, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 100, power, pol: 's' },
    { id: 'M' + id, type: 'eom', name: 'M' + id, x: 0, y, angle: 0, length: 2, emode: 'amplitude', vpi: 5, bias: 90, beta: own ? own[1] : 0, fm: own ? own[0] / 1e6 : 0 }, ...(own ? [] : [{ id: 'G' + id, type: 'elec', kind: 'sig', name: 'G' + id, x: 0, y: 60 + 10 * y, angle: 0, wave: 'sine', f, amp: A }])];
  E.EL.loadProject({ format: 'jekray', version: 1, name: 'two', maxBounces: 40, minPower: 1e-4, light: { rays: light === 'rays', envelope: light === 'envelope', field: light === 'field' }, elements: [
    ...beam('R', RED, 1.5, PR, 1000), ...(green ? beam('V', GREEN, -1.5, PG, 1700) : []),
    { id: 'P', type: 'detector', name: 'P', x: 100, y: 0, angle: 180, length: 10, material: 'si', gain: 1000, bandwidth: 1e12, vmax: 1000, ...det }],
  fibres: own || !wired ? [] : ['R', ...(green ? ['V'] : [])].map(c => ({ a: ['G' + c, 0], b: ['M' + c, 0], wire: true })) });
  E.TRACE.traceScene();
  return by('P');
}
const rR = responsivity({ material: 'si' }, RED), rG = responsivity({ material: 'si' }, GREEN);

test('each colour’s signal comes out at its own responsivity (TB-49)', () => {
  assert.ok(rR > 1.2 * rG);
  for (const light of ['envelope', 'field']) {
    const S = ELEC.detSignalFull(bench({ light, green: false }));
    near(amp(S, 1000), PR * rR * B1, 2e-3, light + ', red alone');
    const el = bench({ light }), T = ELEC.detSignalFull(el);
    near(amp(T, 1000), PR * rR * B1, 2e-3, light + ', red'); near(amp(T, 1700), PG * rG * B1, 2e-3, light + ', green');
    near(T.dc, (PR * rR + PG * rG) / 2, 2e-3, light + ', mean');
    // the photodiode's Signal view and its Readout
    const V = pdSignalAll(el), sw = f => V.tones.find(t => Math.abs(t.f - f) < 1e-3).amp, r = shownReading(el);
    near(sw(1000), PR * B1, 2e-3, 'red’s swing, mW'); near(sw(1700), PG * B1, 2e-3, 'green’s swing, mW'); near(V.dc, (PR + PG) / 2, 2e-3, 'mean, mW');
    near(r.mA, (PR * rR + PG * rG) / 2, 2e-3, 'photocurrent'); near(r.mw, (PR + PG) / 2, 2e-3, 'light');
  }
});
test('and so do beat notes: modulators on their own drive, both at one frequency', () => {
  const beta = 0.6, j = Jn(1, beta);
  for (const light of ['envelope', 'field']) {
    const el = bench({ light, own: [30e6, beta] }), S = pdSignal(el), F = ELEC.detSignalFull(el);
    near(S.tones.find(t => Math.abs(t.f - 30e6) < 1).amp, (PR + PG) * j, 2e-3, light + ', the light’s swing');
    near(amp(S, 30e6), (PR * rR + PG * rG) * j, 2e-3, light + ', pdSignal'); near(amp(F, 30e6), (PR * rR + PG * rG) * j, 2e-3, light + ', output');
  }
});
test('a beat note of one colour, with the other’s light modulated slowly', () => {
  // (the red on its own drive at 30 MHz and a generator at once, the green on a generator alone)
  bench();
  const P = JSON.parse(JSON.stringify({ format: 'jekray', version: 1, ...E.ST.project })), m = P.elements.find(e => e.id === 'MR'); m.beta = 0.6; m.fm = 30;
  E.EL.loadProject(P); E.TRACE.traceScene();
  const S = ELEC.detSignalFull(by('P')), z = Math.PI * A / 5;
  // the red's light (1 − sin(z sin at + β sin bt)) / 2: at b, J1(β) J0(z); at b ± a none (even), at b ± 2a, J1(β) J2(z)
  near(amp(S, 30e6), PR * rR * Jn(1, 0.6) * Jn(0, z), 3e-3, 'at 30 MHz'); near(amp(S, 30e6 + 2000), PR * rR * Jn(1, 0.6) * Jn(2, z), 1e-2, 'at 30.002 MHz');
  near(amp(S, 1000), PR * rR * Jn(1, z) * Jn(0, 0.6), 3e-3, 'at 1 kHz'); near(amp(S, 1700), PG * rG * B1, 3e-3, 'at 1.7 kHz');
});
test('a quadrant photodiode’s outputs: the red above, the green below', () => {
  for (const light of ['envelope', 'field']) {
    const el = bench({ light, det: { qpd: true, gap: 0 } }), R = shownReading(el);
    near(R.mA, (PR * rR + PG * rG) / 2, 3e-3, light + ', photocurrent ' + R.off);
    for (const [ch, sg] of [['sum', 1], ['x', -1]]) near(Math.abs(R.qpd[ch].V), Math.abs(PR * rR + sg * PG * rG) / 2, 5e-3, light + ', ' + ch);
  }
});
test('a quadrant photodiode’s gap set in the diffracted field is in its X and Y at once', () => {
  const el = bench({ light: 'field', wired: false, green: false, det: { qpd: true, gap: 0 } }), x = () => { E.TRACE.traceScene(); return detectorReading(el).qpd; };
  const a = x(); assert.ok(Math.abs(a.x.V) > 0.15);
  el.gap = 6; const b = x(); near(Math.abs(b.x.V) + 1, 1, 1e-3, 'the beam is in the gap');
});
test('two colours in a fibre: a photodetector’s photocurrent and signals', () => {
  const wls = [1310, 1550], r = wls.map(nm => responsivity({ material: 'ingaas' }, nm)), f = [1000, 1700];
  assert.ok(Math.abs(r[0] - r[1]) > 0.05);
  const c = (id, kind, x, y, o) => ({ id, type: 'fcomp', kind, name: id, x, y, angle: 0, ...o }), fib = (a, pa, b, pb) => ({ id: 'f' + a + pa + b + pb, a: [a, pa], b: [b, pb], len: 0.01, loss: 0, conn: 'splice', ftype: 'smf' });
  E.EL.loadProject({ format: 'jekray', version: 1, name: 'fibre', elements: [...wls.flatMap((nm, i) => [c('L' + i, 'laser', 0, 40 * i, { power: 1, wavelength: nm }), c('M' + i, 'eom', 30, 40 * i, { fm: 0, beta: 0, bias: 90, loss: 0, emode: 'amplitude', vpi: 5 }),
    { id: 'G' + i, type: 'elec', kind: 'sig', name: 'G' + i, x: 30, y: 100 + 40 * i, angle: 0, wave: 'sine', f: f[i], amp: A }]), c('C', 'coupler', 60, 0, { ratio: 50, loss: 0 }), c('P', 'pd', 90, 0, { material: 'ingaas', bandwidth: 1e12, vmax: 1000, gain: 1000 })], fibres: [] });
  const P = JSON.parse(JSON.stringify({ format: 'jekray', version: 1, ...E.ST.project }));
  P.fibres = [fib('L0', 0, 'M0', 0), fib('L1', 0, 'M1', 0), fib('M0', 1, 'C', 0), fib('M1', 1, 'C', 1), fib('C', 2, 'P', 0), ...[0, 1].map(i => ({ a: ['G' + i, 0], b: ['M' + i, 2], wire: true }))];
  E.EL.loadProject(P); E.TRACE.traceScene();
  const el = by('P'), S = ELEC.detSignalFull(el);
  const light = [0, 1].map(i => pdSignalAll(el).tones.find(t => Math.abs(t.f - f[i]) < 1e-3).amp);
  assert.ok(light.every(a => a > 0.1 * B1), light.join());
  for (const i of [0, 1]) near(amp(S, f[i]), r[i] * light[i], 1e-6, wls[i] + ' nm');
  near(light[0] / light[1], 1, 0.05, 'their light'); near(S.dc, (r[0] * light[0] + r[1] * light[1]) / 2 / B1, 3e-3, 'mean'); near(shownNet(el).mA, S.dc, 1e-9, 'photocurrent');
});
