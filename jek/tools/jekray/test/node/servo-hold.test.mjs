/* Whether a servo holds what it is there to hold (engines/loop.js holdOf): judged by what a small move of its own output does
   to its input where the run ends, for whatever the loop is made of. An error of 0 V is no lock where the error cannot be
   anything else: the Pound-Drever-Hall example with its modulator at 25 MHz and its oscillator left at 20 MHz read
   'Locked', the laser 292 kHz off and held by nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workerShim } from '../../../shared/worker/shim.js';
globalThis.self = globalThis;
globalThis.location = { hostname: '', hash: '', search: '', href: '' };
workerShim();
const { loadProject, getEl } = await import('../../src/state/elements.js');
const TRACE = await import('../../src/engines/trace.js');
const { ELEC, loopReading, solve } = await import('../../src/engines/elec.js');
const { loopOf } = await import('../../src/engines/loop.js');
const { partHeadline } = await import('../../src/ui/optimise.js');

const E = (id, kind, o) => ({ id, type: 'elec', kind, name: id, x: 0, y: 200, angle: 0, ...o });
const wires = L => L.map(([a, i, b, j]) => ({ a: [a, i], b: [b, j], wire: true }));
const open = (elements, fibres, bench) => {
  loadProject(bench || { format: 'jekray', version: 1, name: 't', ghosts: false, light: { rays: false, envelope: true, field: false }, elements, fibres });
  TRACE.setLastTraceKey(null); TRACE.traceScene(); solve();
  const S = getEl('servo'), L = loopOf(S), rows = ELEC.readout(S)[0];
  return { L, says: partHeadline(S), lock: rows.filter(r => /^Lock/.test(r[0])).map(r => r[1]).join(), notes: rows.filter(r => r[0] === 'Note').map(r => r[1]).join(' | ') };
};
/* a Michelson interferometer held on the side of its fringe at 1.26 V by a mirror on a piezo of 20 nm a volt */
const mirror = (id, name, x, y, angle, o) => ({ id, type: 'mirror', name, x, y, angle, length: 25.4, ...o });
const round = [['pd', 0, 'servo', 0], ['dc', 0, 'servo', 1], ['servo', 2, 'm1', 0]];
const michelson = (servo, { more = [], w = round, pd = {}, k = 20 } = {}) => open([
  { id: 's', type: 'source', name: 'Source 1', x: -80, y: 0, angle: 0, wavelength: 633, power: 1, gauss: true, w0: 1, z0: 50, width: 2 },
  { id: 'bs', type: 'cube', name: 'BS', x: 0, y: 0, angle: 0, size: 12.7, mode: 'npbs', reflect: 50 }, mirror('m1', 'Mirror 1', 25, 0, 180, { piezo: true, piezoK: k }), mirror('m2', 'Mirror 2', 0, 25, 270),
  { id: 'pd', type: 'detector', name: 'Detector 1', x: 0, y: -40, angle: 90, length: 3.6, gain: 10000, ...pd }, E('servo', 'servo', { tsim: 0.05, ...servo }), E('dc', 'dc', { v: 1.26 }), ...more], wires(w));
const wall = x => ({ id: 'wall', type: 'screen', name: 'Card', x, y: 0, angle: 180, length: 20 });

/* the line at the top of the servo's panel: the same judgement in a few words (engines/elec.js servoSays) */
const line = () => partHeadline(getEl('servo'));
test('a servo\u2019s panel says in its first line whether the loop holds, and how far off it is', () => {
  // (no integrator: what its loop gain leaves of the error, not nothing)
  const { L } = michelson({ ki: 0, kp: 5 }), said = /^Holding: error (.*) mV$/.exec(line());
  assert.ok(said, line()); assert.ok(Math.abs(+said[1].replace('\u2212', '-') - L.e * 1e3) <= Math.abs(L.e) * 51, line() + ' for ' + L.e);
  assert.equal(michelson({ vmin: -0.01, vmax: 0.01 }).L.hold.kind, 'rail'); assert.equal(line(), 'Not holding: at the end of its range');
  assert.equal(michelson({}, { more: [wall(-60)] }).L.hold.kind, 'none'); assert.equal(line(), 'Not holding: no error signal');
  michelson({ kp: 0, ki: 0 }); assert.equal(line(), 'Not holding: its gains are all 0');
  michelson({ kp: 0, ki: 0, lock: 'off' }); assert.equal(line(), 'Open: its output stands at its offset');
  michelson({}, { w: [['pd', 0, 'servo', 0]] }); assert.equal(line(), '', 'round no loop there is nothing to say');
});
test('a loop that swings says that it oscillates, one another drive moves how far its error goes', () => {
  const say = () => partHeadline(getEl('S')), load = f => { loadProject(JSON.parse(readFileSync(f, 'utf8'))); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); };
  load(new URL('../usersim/files/power-lock-ringing.jekray', import.meta.url));
  assert.match(say(), /^Oscillating at 1\.4\d* kHz, 100 mV either way on its output$/); assert.equal(loopOf(getEl('S')).hold.kind, 'osc');
  load(new URL('../usersim/files/power-lock.jekray', import.meta.url));
  assert.match(say(), /^Holding: error \u00b1480 \u00b5V$/);
});

test('a ring that dies away is still settling, on one side of the critical gain; on the other, or coming down to a swing that stays, it oscillates', () => {
  // the laser's power held through a third-order Butterworth low-pass at 1 kHz: a gain of 3 is critical (its phase is -180 degrees
  // at sqrt 2 kHz, where it passes 1/3); an integrator's, 4736 (|F| = ki / 2 pi f at 707 Hz, where the filter turns 90)
  const at = o => { const d = JSON.parse(readFileSync(new URL('../usersim/files/power-lock-ringing.jekray', import.meta.url), 'utf8')); Object.assign(d.elements.find(e => e.id === 'S'), { voff: -0.45, vmin: -1, vmax: 1 }, o);
    loadProject(d); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); const S = getEl('S'), L = loopOf(S), rows = Object.fromEntries(ELEC.readout(S)[0]); return { L, rows, line: partHeadline(S), pd: partHeadline(getEl('P')) }; };
  for (const [o, f] of [[{ kp: 2.9 }, '1.4 kHz'], [{ kp: 2.99 }, '1.4 kHz'], [{ kp: 0, ki: 4500 }, '700 Hz']]) {
    const { L, rows, line, pd } = at(o), why = JSON.stringify([o, line, L.ring, L.osc]);
    assert.equal(line, 'Still settling: rings at ' + f + ', dying away. A longer run shows where it ends', why);
    assert.ok(L.pm > 0 && L.gm > 1 && !L.osc && !L.tones.length && L.hold.kind === 'ring', why);
    assert.match(rows.Lock, /^Not held: it still rings at the end of the run, dying away$/); assert.match(rows.Rings, /dying away/); assert.ok(!('Oscillates' in rows));
    assert.match(rows.Note, /still rings .* Raise \u201cLoop solved for\u201d/); assert.match(pd, /still rings at the end of the run, dying away/);
  }
  // (how fast it dies: the closed loop's own pole, (1 + s)(1 + s + s^2) = -kp by Newton's steps, s in units of 2 pi 1 kHz)
  let s = [0, Math.SQRT2]; const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  for (let k = 0; k < 50; k++) { const q = mul(s, s), c = mul(q, s), F = [1 + 2 * s[0] + 2 * q[0] + c[0] + 2.9, 2 * s[1] + 2 * q[1] + c[1]], D = [2 + 4 * s[0] + 3 * q[0], 4 * s[1] + 3 * q[1]], m = D[0] ** 2 + D[1] ** 2, z = mul(F, [D[0] / m, -D[1] / m]); s = [s[0] - z[0], s[1] - z[1]]; }
  const half = Math.LN2 / (-s[0] * 2 * Math.PI * 1000), R = at({ kp: 2.9 }).L.ring;
  assert.ok(Math.abs(R.half / half - 1) < 0.01, R.half + ' s for ' + half);
  assert.match(at({ kp: 2.9, tsim: 0.2 }).line, /^Holding: error \u221213 mV$/);
  for (const o of [{ kp: 3.01 }, { kp: 3.1 }, { kp: 0, ki: 4760 }, { kp: 3.05, vmin: -0.6, vmax: -0.4, voff: -0.6, tsim: 0.02 }]) {
    const { L, rows, line } = at(o); assert.match(line, /^Oscillating at /, JSON.stringify(o)); assert.ok(L.osc && !L.ring && L.hold.kind === 'osc' && 'Oscillates' in rows && !('Rings' in rows));
  }
});

test('a loop that holds says nothing against itself, and its slope is the fringe\u2019s', () => {
  const { L, lock } = michelson({});
  assert.deepEqual(L.hold, { ok: true }); assert.equal(lock, '');
  // V = A (1 + cos(4 pi k u / lambda)), A half of the 3.258 V at the top of the fringe: its slope at 1.26 V
  const top = michelson({ kp: 0, ki: 0 }).L.e + 1.26, A = top / 2, want = 4 * Math.PI * 20 / 633 * Math.sqrt(A * A - (1.26 - A) ** 2);
  assert.ok(Math.abs(L.slope / want - 1) < 2e-3, L.slope + ' V/V, the fringe\u2019s ' + want);
  assert.match(partHeadline(getEl('pd')), /does not hold it: its gains are all 0/);
});

test('a loop that holds nothing says so, and why, whatever it is that is missing', () => {
  const mix = [['pd', 0, 'Mixer', 0], ['Mixer', 2, 'Filter', 0], ['Filter', 1, 'servo', 0], ['servo', 2, 'm1', 0]], M = [E('Mixer', 'mixer'), E('Filter', 'lpf', { fc: 1e4 })];
  for (const [what, args, kind, note] of [
    ['the beam blocked', [{}, { more: [wall(-60)] }], 'none', /No light reaches Detector 1/],
    ['the photodiode off the light', [{}, { pd: { x: 100 } }], 'none', /No light reaches Detector 1/],
    ['the moved arm blocked: light, but none that the piezo changes', [{}, { more: [wall(14)] }], 'none', /does not change as Mirror 1\u2019s piezo input moves/],
    ['a piezo of 0 nm a volt', [{}, { k: 0 }], 'none', /does not change as Mirror 1/],
    ['a mixer with nothing at its other input', [{ kp: 0 }, { w: mix, more: M }], 'none', /Nothing reaches Mixer\u2019s other input: it is not wired/],
    ['a mixer with an oscillator and no tone on the light', [{ kp: 0 }, { w: [...mix, ['Osc', 0, 'Mixer', 1]], more: [...M, E('Osc', 'sig', { f: 1e6, amp: 1 })] }], 'none', /nothing at 1 MHz, the frequency of Osc/],
    ['gains of 0', [{ kp: 0, ki: 0 }], 'gain', /^/],
    ['a gain too small', [{ kp: 0.01, ki: 0 }], 'weak', /^/],
    ['the integrator at its limit', [{ kp: 0, ilim: 0.01 }], 'limit', /integrator stands at its limit/],
    ['the output at the end of its range', [{ vmin: -0.01, vmax: 0.01 }], 'rail', /end of its range/],
    ['a run too short to settle', [{ tsim: 0.01 }], 'moving', /Not settled/]]) {
    const { L, lock, notes } = michelson(...args);
    assert.equal(L.hold.ok, false, what); assert.equal(L.hold.kind, kind, what + ': ' + JSON.stringify(L.hold));
    assert.equal(lock, 'Not held: ' + L.hold.why, what); assert.match(notes, note, what);
    assert.equal(loopReading(getEl('pd')).no, L.hold.why, what);
  }
  // no loop at all: nothing is said to be held
  const { L, lock } = michelson({}, { w: [['pd', 0, 'servo', 0]] });
  assert.equal(L, null); assert.equal(lock, '');
});

/* A laser's power held by the 1 MHz its light is modulated at, brought down by a mixer: no cavity, no Pound-Drever-Hall */
const beat = fOsc => open([
  { id: 'L', type: 'source', name: 'Laser', x: -50, y: 0, angle: 0, wavelength: 1064, width: 0.5, rays: 1, gauss: true, w0: 0.3, z0: 50, power: 1, ext: true, modk: 100, pol: 's' },
  { id: 'M', type: 'eom', name: 'Modulator', x: 0, y: 0, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, beta: 0.3, fm: 1 },
  { id: 'pd', type: 'detector', name: 'PD', x: 50, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, bandwidth: 1e8 },
  E('Mixer', 'mixer', { k: 10 }), E('Osc', 'sig', { f: fOsc, amp: 1 }), E('Filter', 'lpf', { fc: 1e4, order: 1 }), E('servo', 'servo', { kp: 0, ki: 2000, sp: -0.5, sign: 1, tsim: 0.02 })],
wires([['pd', 0, 'Mixer', 0], ['Osc', 0, 'Mixer', 1], ['Mixer', 2, 'Filter', 0], ['Filter', 1, 'servo', 0], ['servo', 2, 'L', 0]]));
test('a mixer given two frequencies brings down no steady error: the loop says so, with both', () => {
  const same = beat(1e6), off = beat(1.25e6);
  assert.notEqual(same.L.hold.kind, 'none', JSON.stringify(same.L.hold)); assert.ok(same.L.slope > 0.01, 'slope ' + same.L.slope);
  assert.doesNotMatch(same.notes, /one frequency/);
  assert.equal(off.L.hold.kind, 'none', JSON.stringify(off.L.hold));
  assert.match(off.notes, /Mixer has from the light is at 1 MHz, the drive of Modulator, and Osc is at 1\.25 MHz: what it brings down goes round at 250 kHz/);
});

/* the Pound-Drever-Hall example: one oscillator wired to its modulator and its mixer. own: as it was, the modulator on a drive of
   its own (whose sign is a generator's the other way, engines/loop.js, so the servo's too) with the oscillator on the mixer alone */
const pdh = ({ own, f = 20, quiet } = {}) => {
  const d = JSON.parse(readFileSync(new URL('../../../demos/pdh-lock.jekray', import.meta.url), 'utf8')), el = id => d.elements.find(e => e.id === id);
  Object.assign(el('servo'), { ki: 200000, tsim: 1e-3 }); el('oscillator').f = f * 1e6; if (quiet) el('laser-frequency-noise').psd = 0;
  if (own) { d.fibres = d.fibres.filter(F => F.b[0] !== 'eom'); Object.assign(el('eom'), { fm: own, beta: 1.08 }); el('servo').sign = -1; }
  return open(null, null, d);
};
test('a Pound-Drever-Hall lock with its modulator at 25 MHz and its mixer\u2019s oscillator at 20 MHz is not locked', () => {
  const off = pdh({ own: 25 }), c = off.L.cavs[0];
  assert.ok(Math.abs(c.off) < c.linewidth, 'left within a linewidth, by chance');
  assert.match(off.lock, /^Not locked: there is no error signal/); assert.equal(off.says, 'Not holding: no error signal');
  assert.match(off.notes, /25 MHz.*20 MHz.*Set the two to one frequency/);
});

test('the Pound-Drever-Hall example\u2019s one oscillator locks it as a drive of the modulator\u2019s own at that frequency does, and at another frequency still', () => {
  const old = pdh({ own: 20, quiet: true }), was = old.L, now = pdh({ quiet: true }), L = now.L;
  // (its depth pi 1 V / 2.909 V = 1.07995 rad for 1.08)
  for (const k of ['fu', 'pm', 'slope']) assert.ok(Math.abs(L[k] / was[k] - 1) < 1e-4, k + ': ' + L[k] + ' for ' + was[k]);
  assert.ok(Math.abs(L.u - was.u) < 1e-6 && Math.abs(L.cavs[0].off - was.cavs[0].off) < 1, [L.u, was.u, L.cavs[0].off, was.cavs[0].off].join());
  assert.equal(old.lock, 'Locked'); assert.equal(now.lock, 'Locked');
  const other = pdh({ f: 25, quiet: true }); assert.equal(other.lock, 'Locked'); assert.match(other.says, /^Holding: error /);
});

test('a loop whose output reaches the end of its range for part of the other drive\u2019s cycle does not hold, and says for how much of it', () => {
  const at = f => { const d = JSON.parse(readFileSync(new URL('../usersim/files/power-lock.jekray', import.meta.url), 'utf8')); f(id => d.elements.find(e => e.id === id));
    loadProject(d); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); const S = getEl('S'); return { hold: loopOf(S).hold, line: partHeadline(S), pd: partHeadline(getEl('P')), rows: Object.fromEntries(ELEC.readout(S)[0]) }; };
  // 1 mW through a modulator of 5 V a half wave at its half way, T = (1 - sin(pi V / 5)) / 2 or its mirror, held at 0.4 mW: the
  // laser's 1 + u has to be 0.4 / T, which is over 11 while T < 0.4 / 11
  const want = 0.5 - Math.asin(Math.asin(1 - 0.8 / 11) / (Math.PI / 2)) / Math.PI, big = at(e => { e('G').amp = 2.5; });
  assert.equal(big.hold.kind, 'rail'); assert.ok(Math.abs(big.hold.share - want) < 0.01, big.hold.share + ' for ' + want);
  assert.match(big.line, /^Not holding: at the end of its range for 2\d% of the cycle$/); assert.match(big.pd, /does not hold it: its output is at the end of its range for 2\d% of the cycle/);
  assert.match(big.rows.Lock, /for 2\d% of the cycle/);
  assert.match(at(e => Object.assign(e('S'), { vmin: -0.1, vmax: 0.1 })).line, /^Not holding: at the end of its range for 9\d% of the cycle$/);
  assert.equal(at(e => { e('S').ilim = 0.1; }).hold.kind, 'limit');
  // (within a range just wide enough it holds as before; past the most the modulator turns, for longer)
  assert.match(at(e => Object.assign(e('S'), { vmin: -0.45, vmax: 0.45 })).line, /^Holding: error \u00b1480 \u00b5V$/);
  const more = at(e => { e('G').amp = 3; }).hold; assert.ok(Math.abs(more.share - (0.5 - Math.asin(Math.asin(1 - 0.8 / 11) / (0.6 * Math.PI)) / Math.PI)) < 0.01, JSON.stringify(more));
});
test('a loop whose light goes dark, or slips past the turn of its error signal, as another signal takes it round does not hold', () => {
  // the mirror pushed by a generator beside the servo at 10 Hz; an integrator can follow no quicker than ki times the largest error.
  // zero: the 1.26 V taken off the photodiode before the servo, whose error signal then goes either side of nothing
  const at = (amp, zero) => michelson({ kp: 0, ki: 500, tsim: 0.2, vmin: -60, vmax: 60, ilim: 60 }, { more: [E('add', 'sum', {}), E('g', 'sig', { wave: 'sine', f: 10, amp }), E('off', 'sum', { ga: 1, gb: -1 })],
    w: [...(zero ? [['pd', 0, 'off', 0], ['dc', 0, 'off', 1], ['off', 2, 'servo', 0]] : round.slice(0, 2)), ['servo', 2, 'add', 0], ['g', 0, 'add', 1], ['add', 2, 'm1', 0]] });
  for (const zero of [false, true]) { const { L, says } = at(8, zero); assert.ok(L.hold.ok, JSON.stringify(L.hold)); assert.match(says, /^Holding: error /); }
  // (the bench traced as often as it may be before the run was over: whether it holds is not known)
  const cut = at(13, true); assert.deepEqual([cut.L.hold.ok, cut.L.hold.kind], [null, 'short']); assert.match(cut.says, /^Not worked out to its end/); assert.match(cut.lock, /^Not known: /);
  assert.match(partHeadline(getEl('pd')), /, the servo\u2019s loop not worked out to its end$/); assert.doesNotMatch(partHeadline(getEl('pd')), /does not hold/);
  const dark = at(12, false), slip = at(12, true);
  assert.equal(dark.L.hold.kind, 'swing'); assert.match(dark.says, /^Not holding: its error is as large as its setpoint for \d+% of the cycle$/);
  assert.equal(slip.L.hold.kind, 'slip'); assert.match(slip.says, /^Not holding: it slips, past the turn of its error signal for \d+% of the cycle$/);
});

test('a loop past its gain margin that stands where it balances is not stable: a push of next to nothing grows there; short of it the push dies', () => {
  // the third-order low-pass again, critical at a gain of 3, at 1.41 kHz; its offset, -0.5 V, is where the loop balances
  const at = o => { const d = JSON.parse(readFileSync(new URL('../usersim/files/power-lock-ringing.jekray', import.meta.url), 'utf8')); Object.assign(d.elements.find(e => e.id === 'S'), o);
    loadProject(d); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); return { L: loopOf(getEl('S')), line: partHeadline(getEl('S')), pd: partHeadline(getEl('P')) }; };
  for (const kp of [3.01, 3.02, 3.05, 3.1]) {
    const q = at({ kp }); assert.equal(q.line, 'Not stable: the least disturbance sets it ringing at 1.4 kHz', kp + ': ' + q.line);
    assert.ok(q.L.evals < 20, 'traces: ' + q.L.evals); assert.match(q.pd, /does not hold it: it is not stable/); assert.ok(!q.L.psdE);
  }
  for (const kp of [2.5, 2.9, 2.99]) { const q = at({ kp }); assert.match(q.line, /^Holding: error /, kp + ': ' + q.line); }
  assert.match(at({ kp: 3.05, sp: 0.49 }).line, /^Oscillating at 1\.4\d* kHz/);
});
test('a lock on a light near nothing is solved to its end: the bench is traced more finely along the drive that bends the light alone', () => {
  // the laser goes dark at -1 V on it, whatever the modulator does: a kink across one drive of the two. What is left goes as the setpoint
  for (const sp of [0.03, 0.02, 0.01]) {
    const d = JSON.parse(readFileSync(new URL('../usersim/files/power-lock.jekray', import.meta.url), 'utf8')); d.elements.find(e => e.id === 'S').sp = sp;
    loadProject(d); TRACE.setLastTraceKey(null); TRACE.traceScene(); solve(); const L = loopOf(getEl('S'));
    assert.ok(L.hold.ok, sp + ' V: ' + JSON.stringify(L.hold)); assert.ok(L.evals < 400, sp + ' V: ' + L.evals + ' traces');
    assert.ok(Math.abs(L.cycle.e[1] / sp / (475.1e-6 / 0.4) - 1) < 0.03, sp + ' V: ' + L.cycle.e);
  }
});
