#!/usr/bin/env node
/* The third campaign's benches (tasks3.mjs), written and read back:  node make3.mjs   Each prints what its detectors read in
   Steady state, for the judges. A photodiode gives 1 V a mW; laser 1064 nm, 1 mW. */
import { writeFileSync } from 'node:fs';
import { engine } from '../../../headless.mjs';
await engine();
const { loadProject, getEl } = await import('../../../src/state/elements.js');
const TRACE = await import('../../../src/engines/trace.js');
const { shownReading, elecExtra, solve } = await import('../../../src/engines/elec.js');
const { portsOf } = await import('../../../src/engines/fibre.js');
const { loopOf } = await import('../../../src/engines/loop.js');
const laser = (id, y, o) => ({ id, type: 'source', name: 'Laser', x: -100, y, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 100, power: 1, pol: 's', ...o });
const pd = (id, y, o) => ({ id, type: 'detector', name: 'Photodiode', x: 100, y, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e8, ...o });
const eom = (id, y, o) => ({ id, type: 'eom', name: 'Modulator', x: 0, y, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, beta: 0, ...o });
const gen = (id, f, o) => ({ id, type: 'elec', kind: 'sig', name: 'Generator', x: 0, y: 130, angle: 0, wave: 'sine', f, amp: 1, compact: true, ...o });
const scope = o => ({ id: 'O', type: 'elec', kind: 'scope', name: 'Scope', x: 230, y: 130, angle: 0, compact: true, ...o });
const servo = o => ({ id: 'S', type: 'elec', kind: 'servo', name: 'Servo', x: -20, y: -110, angle: 0, compact: true, sign: -1, sp: 0.4, ilim: 10, bw: 1e8, kp: 1, ki: 2000, tsim: 0.05, ...o });
const LOCK = [['P', 0, 'S', 0], ['S', 2, 'L', 'mod'], ['P', 0, 'O', 0], ['S', 2, 'O', 1]], held = { ext: true, modk: 100 };
const fl = (id, kind, x, y, o) => ({ id, type: 'fcomp', kind, name: id, x, y, angle: 0, ...o }), feom = (id, x, y) => fl(id, 'eom', x, y, { emode: 'phase', vpi: 5, bias: 90, beta: 0, loss: 0 });
const fib = (a, pa, b, pb) => ({ id: 'f' + a + pa + b + pb, a: [a, pa], b: [b, pb], len: 0.5, loss: 0, conn: 'splice', ftype: 'smf' });
const BENCH = {
  'modulated-beam': [[laser('L', 0), eom('E', 0, { bias: 0 }), pd('P', 0), gen('G', 1, { amp: 2 }), scope({ span: 3 })], [['G', 0, 'E', 'mod'], ['P', 0, 'O', 0], ['G', 0, 'O', 1]]],
  'power-lock': [[laser('L', 0, held), eom('E', 0), pd('P', 0), servo(), gen('G', 0.5, { amp: 0.5 }), scope()], [...LOCK, ['G', 0, 'E', 'mod']]],
  'power-lock-ringing': [[laser('L', 0, held), pd('P', 0), { id: 'F', type: 'elec', kind: 'lpf', name: 'Low-pass', x: 90, y: -110, angle: 0, fc: 1000, order: 3 }, servo({ sp: 0.5, kp: 14, ki: 0, voff: -0.5, vmin: -0.6, vmax: -0.4 }), scope({ span: 0.01 })], [['P', 0, 'F', 0], ['F', 1, 'S', 0], ['S', 2, 'L', 'mod'], ['P', 0, 'O', 0], ['S', 2, 'O', 1]]],
  'power-lock-stuck': [[laser('L', 0, held), pd('P', 0), servo({ sp: 3, vmin: -1, vmax: 1 }), scope()], LOCK],
  'mixed-drives': [[laser('L', 0, held), eom('E', 0, { x: -40 }), eom('F', 0, { x: 0, name: 'Fast modulator' }), { id: 'N', type: 'filter', name: 'Filter', x: 45, y: 0, angle: 0, length: 12.7, ftype: 'nd', od: 0.2, sweeps: { od: { min: 0.1, max: 0.3, freq: 0.1, phase: 0, wave: 'sine' } } }, pd('P', 0), servo({ sp: 0.1 }), gen('G', 0.5, { amp: 0.5, name: 'Slow generator' }), gen('H', 2e7, { amp: 0.5, x: 110, name: 'Fast generator' }), scope()], [...LOCK, ['G', 0, 'E', 'mod'], ['H', 0, 'F', 'mod']]],
  'three-tones': [[fl('Laser', 'laser', -300, 0, { power: 1, wavelength: 1550 }), fl('Splitter', 'coupler', -150, 0, { ratio: 50, loss: 0 }), feom('Modulator A', -50, 60), feom('Modulator B', 50, 60), feom('Modulator C', 0, -60), fl('Combiner', 'coupler', 150, 0, { ratio: 50, loss: 0 }), fl('Photodiode', 'pd', 300, 30, { bandwidth: 1e8 }), fl('Photodiode 2', 'pd', 300, -30, { bandwidth: 1e8 }), gen('G', 1000, { x: -60, y: 180, name: 'Generator A' }), gen('H', 1414.2, { x: 60, y: 180, name: 'Generator B' }), gen('K', 1732.05, { x: 0, y: -180, name: 'Generator C' })],
    [['G', 0, 'Modulator A', 'mod'], ['H', 0, 'Modulator B', 'mod'], ['K', 0, 'Modulator C', 'mod']], [fib('Laser', 0, 'Splitter', 0), fib('Splitter', 2, 'Modulator A', 0), fib('Modulator A', 1, 'Modulator B', 0), fib('Modulator B', 1, 'Combiner', 0), fib('Splitter', 3, 'Modulator C', 0), fib('Modulator C', 1, 'Combiner', 1), fib('Combiner', 2, 'Photodiode', 0), fib('Combiner', 3, 'Photodiode 2', 0)]],
  'driven-24': [Array.from({ length: 24 }, (_, i) => { const y = 300 - 26 * i, n = s => s + ' ' + (i + 1); return [laser('L' + i, y, { name: n('Laser') }), eom('E' + i, y, { name: n('Modulator') }), pd('P' + i, y, { name: n('Photodiode') })]; }).flat().concat([gen('G', 1, { x: -220, y: 60, name: 'Slow generator' }), gen('H', 1e6, { x: -220, y: -60, name: 'Fast generator' })]), Array.from({ length: 24 }, (_, i) => [i % 2 ? 'H' : 'G', 0, 'E' + i, 'mod'])],
};
const port = (id, name) => { if (typeof name === 'number') return name; const E = getEl(id), X = elecExtra(E), i = X.findIndex(p => p.name === name); return portsOf(E).length - X.length + (i < 0 ? 0 : i); };
for (const [n, [elements, wires, fibres = []]] of Object.entries(BENCH)) {
  const P = { format: 'jekray', version: 1, name: n, light: { rays: false, envelope: true, field: false }, elements };
  loadProject({ ...structuredClone(P), fibres });
  P.fibres = [...fibres, ...wires.map(([a, p, b, q]) => ({ a: [a, port(a, p)], b: [b, port(b, q)], wire: true }))];
  loadProject(structuredClone(P)); const t = Date.now(); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
  console.log(n, Date.now() - t + ' ms', elements.filter(e => e.type === 'detector' || e.kind === 'pd').slice(0, 3).map(e => { const r = shownReading(getEl(e.id)) || {}; return e.id + ': ' + JSON.stringify({ mw: r.mw, span: r.span && r.span.mw, V: r.V, no: r.refused }); }).join('  '), getEl('S') ? JSON.stringify((({ u, e, refused, settled, osc }) => ({ u, e, refused, settled, osc }))(loopOf(getEl('S')) || {})) : '');
  writeFileSync(new URL(`./${n}.jekray`, import.meta.url), JSON.stringify(P, null, 1) + '\n');
}
process.exit(0);
