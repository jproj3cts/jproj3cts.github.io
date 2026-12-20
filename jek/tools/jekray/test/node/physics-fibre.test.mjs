/* Physics regressions: a PM fibre's Jones matrix keeps power, a fibre amplifier's saturated
   output stays near its rating, Boyd-Kleinman's best period agrees with the given-period
   figure and is shorter than the plane-wave one, and a cell's field-free lines saturate as the
   Zeeman lines do as the field goes to nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../../src/core/constants.js';                              // first, before any stand-in: Node is not a page
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const STATE = await import('../../src/state/project.js');
const { loadProject } = await import('../../src/state/elements.js');
await import('../../src/engines/trace.js');
const FIBRE = await import('../../src/engines/fibre.js');
const { nlcConvert } = await import('../../src/core/nlc.js');
const { atomLines } = await import('../../src/core/traps.js');
const { zeemanLines } = await import('../../src/core/zeeman.js');
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' ' + a + ' vs ' + b);

// fibreJones is the module's own: taken from its source with the matrix helpers it uses
const src = fs.readFileSync(new URL('../../src/engines/fibre.js', import.meta.url), 'utf8');
const grab = re => { const m = src.match(re); assert.ok(m, 'found ' + re); return m[0]; };
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const { fibreJones, J2 } = new Function('cmul', 'deg', [grab(/const ci = \{[^\n]*\n/), grab(/const J2 = \{[\s\S]*?\n\};\n/),
  grab(/function fibreJones[\s\S]*?\n\}\n/), 'return { fibreJones, J2 };'].join('\n'))(cmul, Math.PI / 180);

test('PM fibre: unitary at any length, wavelength and input, cross-coupling c^2', () => {
  let lo = Infinity, hi = 0;
  for (let len = 0.5; len < 3; len += 0.0137) for (const nm of [1530, 1550, 1570]) for (const key of [0, 30]) {
    const M = fibreJones({ ftype: 'pm', len, beat: 3, per: 25, key }, nm);
    for (const E of [[1, 0, 0, 0], [Math.SQRT1_2, 0, Math.SQRT1_2, 0], [Math.SQRT1_2, 0, 0, Math.SQRT1_2]]) {
      const o = J2.app(M, E), P = o.reduce((s, v) => s + v * v, 0);
      lo = Math.min(lo, P); hi = Math.max(hi, P);
    }
  }
  near(lo, 1, 1e-12, 'min power'); near(hi, 1, 1e-12, 'max power');
  const o = J2.app(fibreJones({ ftype: 'pm', len: 1, beat: 3, per: 25, key: 0 }, 1550), [1, 0, 0, 0]);
  near(o[2] ** 2 + o[3] ** 2, Math.pow(10, -2.5), 1e-12, 'cross-coupled power');
});

test('fibre amplifier: a hard drive adds no more than its rated saturated output', () => {
  const demo = JSON.parse(fs.readFileSync(new URL('../../../demos/fibre-amplifier.jekray', import.meta.url), 'utf8'));
  const run = (inDbm, g0, psat) => {
    const d = structuredClone(demo);
    Object.assign(d.elements.find(e => e.kind === 'amp'), { g0, psat });
    d.elements.find(e => e.kind === 'laser').power = Math.pow(10, inDbm / 10);                  // mW
    loadProject(d);
    const net = FIBRE.fibreNetCached(), A = STATE.project.elements.find(e => e.kind === 'amp');
    const Pin = FIBRE.netPower(net.inn.get(FIBRE.pkey(A.id, 0)), net.keys) * 1e-3;    // W
    return { Pin, G: FIBRE.ampGain(A, A.centre) };
  };
  // the laser's power, dBm (the demo loses 4 dB on the way to the amplifier)
  for (const [inDbm, g0, psat] of [[21, 20, 17], [10, 25, 17], [0, 30, 10], [25, 20, 17]]) {
    const { Pin, G } = run(inDbm, g0, psat), Ps = Math.pow(10, psat / 10) * 1e-3;
    assert.ok(G >= 1 && G <= Math.pow(10, g0 / 10), 'gain in range ' + G);
    assert.ok(G * Pin - Pin <= Ps * (1 + 1e-6), 'added ' + (G * Pin - Pin) + ' W, rated ' + Ps);
    // the homogeneous form itself, Ps = Psat / ln G0
    const G0 = Math.pow(10, g0 / 10);
    near(Math.log(G), Math.log(G0) - (G - 1) * Pin / (Ps / Math.log(G0)), 1e-6, 'implicit gain');
  }
  // 20 dB, 17 dBm rated, 17 dBm in: the old G = G0 / (1 + G Pin / Psat) gave 26.8 dBm out
  const { Pin, G } = run(21, 20, 17);
  near(10 * Math.log10(Pin * 1e3), 17, 0.1, 'input');
  assert.ok(10 * Math.log10(G * Pin * 1e3) < 20.5, 'output ' + 10 * Math.log10(G * Pin * 1e3) + ' dBm');
  const small = run(-40, 20, 17);
  near(10 * Math.log10(small.G), 20, 0.01, 'small signal');
});

test('SHG: best period shorter than the plane-wave one, and the same h when given', () => {
  const b = nlcConvert({ material: 'ppln', temp: 25, nlLen: 20, period: 0 }, 1, 1064, [0, 1.6], 1);
  assert.ok(b.period < b.periodPW, b.period + ' < ' + b.periodPW);
  assert.ok(b.sigma > 0.4 && b.sigma < 0.7, 'sigma ' + b.sigma);
  const g = nlcConvert({ material: 'ppln', temp: 25, nlLen: 20, period: b.period }, 1, 1064, [0, 1.6], 1);
  near(g.h, b.h, 1e-4, 'h at the best period');
  near(g.sigma, b.sigma, 1e-6, 'sigma at the best period');
  const m = nlcConvert({ material: 'ppln', temp: 25, nlLen: 20, period: 2 * b.periodPW - b.period }, 1, 1064, [0, 1.6], 1);
  assert.ok(m.h < 0.5 * b.h, 'mirrored period is far off ' + m.h);
  // optimal focusing, xi = 2.84: h = 1.068
  const o = nlcConvert({ material: 'ppln', temp: 25, nlLen: 20, period: 0 }, 1, 1064, [0, 10 / 2.84 / b.n1], 1);
  near(o.xi, 2.84, 1e-6); near(o.h, 1.068, 2e-3, 'BK optimum');
});

test('cell lines: field-free saturation is the Zeeman model at B -> 0, line by line', () => {
  for (const atom of ['Rb', 'Cs', 'K']) for (const line of ['D1', 'D2']) {
    const z = zeemanLines(atom, line, 1e-4).filter(l => l.q === 1);
    const all = atomLines(atom, line);
    // 41K's D2 F' = 0 and 1, 0.01 MHz apart, are held against their components together in physics-k41-asph
    for (const l of all.filter(l => !all.some(o => o !== l && o.iso === l.iso && Math.abs(o.nu - l.nu) < 0.5e6))) {
      const c = z.filter(m => m.iso === l.iso && Math.abs(m.nu - l.nu) < 2e6);
      const kz = c.reduce((s, m) => s + m.S * m.S / m.Isat, 0) / c.reduce((s, m) => s + m.S, 0);
      near(l.S / l.Isat / kz, 1, 2e-3, atom + ' ' + line + ' ' + l.iso + ' ' + l.Fg + '->' + l.Fe);
    }
  }
  // Rb87 D1, strength-weighted: was 0.039 m^2/W against the Zeeman model's 0.021
  const a = atomLines('Rb87', 'D1'), w = a.reduce((s, l) => s + l.share * l.S * l.S / l.Isat, 0) / a.reduce((s, l) => s + l.share * l.S, 0);
  near(w, 0.0209, 3e-4, 'Rb87 D1');
  near(a[0].Isat0 / 10, 1.496, 0.01, 'cycling Isat0, mW/cm^2');
});

test('fibre bend loss (Marcuse) matches Corning SMF-28 macrobend figures, falls with radius and rises with wavelength', async () => {
  const { besselK1, bendDbPerTurn, fibreBendDb } = await import('../../src/core/bend.js');
  // K1 against tables (Abramowitz and Stegun table 9.8)
  assert.ok(Math.abs(besselK1(1) - 0.6019072302) < 1e-6 && Math.abs(besselK1(2) - 0.1398658818) < 1e-6 && Math.abs(besselK1(3) - 0.0401564311) < 1e-6);
  // Corning SMF-28: 100 turns on a 25 mm radius under 0.05 dB at 1550 nm; one turn on 16 mm under 0.05 dB;
  // one turn on 10 mm about 0.1 to 1 dB (typical measurements); 1310 nm far below 1550 nm
  assert.ok(100 * bendDbPerTurn(25, 1550) < 0.05);
  assert.ok(bendDbPerTurn(16, 1550) < 0.05);
  const r10 = bendDbPerTurn(10, 1550);
  assert.ok(r10 > 0.1 && r10 < 1, 'R 10 mm at 1550 nm: ' + r10);
  assert.ok(bendDbPerTurn(10, 1310) < 0.05 * r10);
  assert.ok(bendDbPerTurn(7.5, 1550) > bendDbPerTurn(10, 1550) && bendDbPerTurn(10, 1625) > r10);
  // a link: turns times one turn's; none straight, none for multimode
  assert.ok(Math.abs(fibreBendDb({ bendR: 10, turns: 3 }, 1550) - 3 * r10) < 1e-12);
  assert.equal(fibreBendDb({ bendR: 0 }, 1550), 0);
  assert.equal(fibreBendDb({ bendR: 10, turns: 1, ftype: 'mm' }, 1550), 0);
});

test('a line of rays standing for a round beam: an aperture at half its width passes a quarter of the power', async () => {
  const { roundWeights } = await import('../../src/engines/trace.js');
  for (const n of [21, 101]) {
    const w = roundWeights(n), at = i => i / (n - 1) - 0.5;
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) / n - 1) < 1e-12, 'the beam’s power kept');
    const frac = r => w.filter((_, i) => Math.abs(at(i)) <= r + 1e-9).reduce((a, b) => a + b, 0) / n;
    assert.ok(Math.abs(frac(0.25) - 0.25) < 0.03, n + ' rays: half the width passes ' + frac(0.25));
    assert.ok(Math.abs(frac(0.5 / Math.SQRT2) - 0.5) < 0.04, n + ' rays: one f-stop halves it, ' + frac(0.5 / Math.SQRT2));
  }
});

test('an amplifier’s spontaneous emission passes a fibre EOM as one wave a slice, with all its power less the loss; a laser still gets its sidebands', () => {
  const fib = (a, pa, b, pb) => ({ id: 'f' + a + b, a: [a, pa], b: [b, pb], len: 1, loss: 0, conn: 'splice', ftype: 'smf' });
  const amp = { id: 'A', type: 'fcomp', kind: 'amp', name: 'SOA', x: 0, y: 0, angle: 0, g0: 25, psat: 10, nf: 8, centre: 1550, bw: 60, iso: 0, soa: true };
  const eom = { id: 'E', type: 'fcomp', kind: 'eom', name: 'EOM', x: 30, y: 0, angle: 0, fm: 1000, beta: 1.08, bias: 90, loss: 3, emode: 'phase', vpi: 5 };
  const pd = id => ({ id, type: 'fcomp', kind: 'pd', name: id, x: 60, y: 0, angle: 0 });
  const run = (elements, fibres) => { loadProject({ format: 'jekray', version: 1, name: 'ase eom', elements, fibres }); return FIBRE.fibreNetCached(); };
  // the amplifier's forward emission straight to a photodiode, then through the modulator
  const bare = run([amp, pd('P')], [fib('A', 1, 'P', 0)]), Pbare = FIBRE.netPower(bare.pd.get('P'), bare.keys);
  const net = run([amp, eom, pd('P')], [fib('A', 1, 'E', 0), fib('E', 1, 'P', 0)]), P = FIBRE.netPower(net.pd.get('P'), net.keys);
  assert.ok(Pbare > 0, 'the amplifier emits: ' + Pbare);
  near(P / Pbare, Math.pow(10, -0.3), 1e-9, 'all the orders’ power together, less 3 dB');
  const waves = [...net.pd.get('P').values()].flat();
  assert.ok(waves.length > 0 && waves.every(w => w.fo === 0), 'no sidebands on the emission: ' + waves.filter(w => w.fo).length + ' of ' + waves.length);
  assert.equal(waves.length, [...bare.pd.get('P').values()].flat().length, 'a wave for each slice and polarisation, as without the modulator');
  // a laser through the same modulator keeps its sidebands
  const las = { id: 'L', type: 'fcomp', kind: 'laser', name: 'Laser', x: -30, y: 0, angle: 0, wavelength: 1550, power: 1, pol: 's' };
  const ln = run([las, eom, pd('P')], [fib('L', 0, 'E', 0), fib('E', 1, 'P', 0)]);
  const lw = [...ln.pd.get('P').values()].flat();
  assert.ok(lw.some(w => w.fo === 1e9) && lw.some(w => w.fo === -1e9), 'a laser’s first sidebands at ±1 GHz');
});
