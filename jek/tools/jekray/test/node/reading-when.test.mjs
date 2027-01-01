/* Of which moment a reading is: every reading's heading says "mean", "now" or "paused" while something drives the light, and
   nothing of it on a bench with nothing driven (TB-10). And the words beside such readings (TB-19, 42, 54, 75). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC } = await import('../../src/engines/elec.js'), { partHeadline } = await import('../../src/ui/optimise.js');
const { tracesWhen, whenTip } = await import('../../src/ui/when.js'), { CLOCK, setClockT } = await import('../../src/state/clock.js');
const by = id => E.ST.project.elements.find(e => e.id === id);
const file = (path, change = () => {}) => { const p = JSON.parse(readFileSync(new URL(path, import.meta.url))); change(p, id => p.elements.find(e => e.id === id)); E.EL.loadProject(p); E.TRACE.traceScene(); };
const bench = change => file('../usersim/files/modulated-beam.jekray', change);
/* seen in Live (rate 1) or Slow motion at time t, running or held there */
const seen = (t, rate, held, f) => {
  CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, held ? t / rate : null])); CLOCK.rate = rate; CLOCK.slow = rate !== 1; setClockT(t / rate);
  try { E.TRACE.traceScene(); return f(); } finally { CLOCK.on = null; CLOCK.rate = 1; CLOCK.slow = false; setClockT(0); }
};
/* the photodiode, or in its place another part that reads the light */
const READS = {
  detector: p => p, screen: p => ({ type: 'screen', id: 'P', name: 'P', x: p.x, y: 0, angle: 180, length: 25 }),
  ccd: p => ({ type: 'ccd', id: 'P', name: 'P', x: p.x, y: 0, angle: 180, nx: 64, ny: 64, pitch: 20, exposure: 1, noise: false }), fibre: p => ({ type: 'fibre', id: 'P', name: 'P', x: p.x, y: 0, angle: 180, core: 8, na: 0.12 }),
};
const withRead = (kind, f, more = () => {}) => bench((p, el) => {
  el('G').f = f; const k = p.elements.indexOf(el('P')); p.elements[k] = READS[kind](p.elements[k]);
  if (kind !== 'detector') p.fibres = p.fibres.filter(F => F.a[0] !== 'P');
  more(p, el);
});
const word = line => (/, (mean|now|paused)\b/.exec(line) || [])[1] || '';

for (const kind of Object.keys(READS)) test('the heading of a ' + kind + ' says mean, now or paused (TB-10)', () => {
  withRead(kind, 1);
  assert.equal(word(partHeadline(by('P'))), 'mean', partHeadline(by('P')));
  seen(0.1, 1, false, () => assert.equal(word(partHeadline(by('P'))), 'now', partHeadline(by('P'))));
  seen(0.1, 1, true, () => assert.equal(word(partHeadline(by('P'))), 'paused', partHeadline(by('P'))));
  // too quick to be seen in Live: a mean, running or not
  withRead(kind, 1e4);
  for (const held of [false, true]) seen(0.3, 1, held, () => assert.equal(word(partHeadline(by('P'))), 'mean', partHeadline(by('P'))));
  seen(2e-5, 1e-4, false, () => assert.equal(word(partHeadline(by('P'))), 'now', 'Slow motion: ' + partHeadline(by('P'))));
  // nothing driven: nothing extra
  withRead(kind, 1, p => { p.fibres = []; });
  assert.ok(partHeadline(by('P')).length > 5); assert.equal(word(partHeadline(by('P'))), ''); assert.equal(tracesWhen(true), '');
});

test('a fibre photodetector has a heading of its own where its light is driven, and a scope’s traces say what they are', () => {
  const one = p => { p.fibres = p.fibres.filter(F => !F.wire || F.a[0] === 'G'); };
  file('../usersim/files/three-tones.jekray', one);
  assert.match(partHeadline(by('Photodiode')), /^[\d.]+ .?W on it, mean \u00b7 [\d.]+ V out$/);
  assert.equal(tracesWhen(false), 'settled'); assert.equal(tracesWhen(false, true), 'being worked out', 'a loop not solved yet');
  bench(); seen(0.1, 1, false, () => { assert.equal(tracesWhen(true), 'now'); assert.equal(tracesWhen(false), 'settled'); }); seen(0.1, 1, true, () => assert.equal(tracesWhen(true), 'paused'));
  file('../usersim/files/three-tones.jekray', p => { p.fibres = p.fibres.filter(F => !F.wire); });
  // (nothing driving it: its reading all the same, the one line of it on its Setup, and no word of a mean)
  assert.match(partHeadline(by('Photodiode')), /^[\d.]+ .?W on it \u00b7 [\d.]+ V out$/);
});

test('the heading’s tooltip says what its word means', () => {
  assert.match(whenTip('0.5 mW on it, mean \u00b7 0.5 V out'), /^mean: over the cycle/); assert.match(whenTip('Spot 1 mm RMS, paused'), /^paused: /); assert.equal(whenTip('0.5 mW on it'), '');
});

test('a photodiode that no light comes to says so, and where a drive shuts its light off for a moment it does not (TB-75)', () => {
  bench((p, el) => { el('P').y = 60; }); assert.equal(partHeadline(by('P')), 'No beam reaches it \u00b7 0 mW on it');
  // a modulator taken past its dark point: nothing at that moment, and light the rest of the cycle
  bench((p, el) => { const M = p.elements.find(e => e.type === 'eom'); M.bias = 90; M.loss = 0; Object.assign(el('G'), { f: 1, amp: M.vpi, offset: 0 }); });
  const said = []; for (let k = 0; k <= 40; k++) seen(k / 40, 1, false, () => said.push(partHeadline(by('P'))));
  assert.ok(!said.some(q => /No beam/.test(q)), JSON.stringify(said.filter(q => /No beam/.test(q)).length));
});

test('a modulator’s shares are said to be at its drive’s mean where it stands there (TB-54)', async () => {
  const { updateReadoutsIn } = await import('../../src/ui/readouts.js');
  const note = () => { const box = { childNodes: [], style: {}, dataset: { readout: 'eom' }, replaceChildren() {} }; try { updateReadoutsIn({ querySelectorAll: () => [box] }, E.ST.project.elements.find(e => e.type === 'eom')); } catch (err) { if (!box._sig) throw err; } return box._sig; };
  withRead('detector', 1); assert.match(note(), /at its drive’s mean/);
  seen(0.1, 1, false, () => { assert.doesNotMatch(note(), /at its drive’s mean/); assert.match(note(), /where its drive has it/); });
  withRead('detector', 1, p => { p.fibres = []; }); assert.match(note(), /at the bias set\./);
});

test('a servo says of a drive too quick for its loop that it does not go through it (TB-42)', async () => {
  const { loopOf } = await import('../../src/engines/loop.js'), notes = f => { file('../usersim/files/power-lock.jekray', (p, el) => { el('G').f = f; }); return loopOf(E.ST.project.elements.find(e => e.kind === 'servo')).loopNotes; };
  assert.deepEqual(notes(0.5), []);
  const N = notes(1e6); assert.equal(N.length, 1, JSON.stringify(N)); assert.match(N[0], /^Modulator’s drive at 1 MHz does not go through the loop: .*as with no servo$/);
});

test('what a copy leaves out is said by the parts it was wired to (TB-66)', async () => {
  const { linksLeft } = await import('../../src/ui/actions.js');
  file('../usersim/files/mixed-drives.jekray');
  const S = by('S'), all = E.ST.project.elements;
  assert.equal(linksLeft([S]), '3 wires to ' + [by('P').name, by('L').name].join(', ') + ' and ' + by('O').name + ' were not copied');
  assert.equal(linksLeft([by('G')]), '1 wire to ' + by('E').name + ' was not copied');
  assert.equal(linksLeft([by('G'), by('E')]), ''); assert.equal(linksLeft(all), '');
});

test('the generator’s amplitude is said to be the peak (TB-19)', () => assert.equal(ELEC.KINDS.sig.params.find(p => p[0] === 'amp')[1], 'Amplitude (peak) (V)'));

test('“paused” is said only when nothing moves: with a sweep playing while each drive is held it is “now”', async () => {
  const { playing } = await import('../../src/ui/sweeps.js'), { benchPlays } = await import('../../src/ui/drives.js');
  withRead('detector', 1);
  seen(0.1, 1, true, () => {
    assert.equal(word(partHeadline(by('P'))), 'paused'); assert.equal(tracesWhen(true), 'paused'); assert.equal(benchPlays(), false);
    playing.set('P|x', { id: 'P', path: 'x' }); try { assert.equal(word(partHeadline(by('P'))), 'now'); assert.equal(tracesWhen(true), 'now'); assert.equal(benchPlays(), true); } finally { playing.clear(); }
  });
});

test('a photodiode that moves with a slow drive says “now”, and its tooltip which quick one it is averaged over', () => {
  // two modulators, 1 Hz and 20 MHz, on one beam
  const two = slow => bench((p, el) => {
    el('G').f = slow; const M = p.elements.find(e => e.type === 'eom'), N = { ...M, id: 'M2', name: 'Second', x: M.x + 15 }, H = { ...el('G'), id: 'H', name: 'Quick generator', f: 2e7, y: el('G').y + 60 }, F = p.fibres.find(q => q.a[0] === 'G' && q.b[0] === M.id);
    p.elements.push(N, H); p.fibres.push({ ...F, id: 'w2', a: ['H', F.a[1]], b: ['M2', F.b[1]] });
  });
  two(1); seen(0.1, 1, false, () => { const t = partHeadline(by('P')); assert.equal(word(t), 'now', t); assert.match(whenTip(t), /^now: .*averaged over Quick generator, 20 MHz, too quick to be seen$/); });
  // both too quick: a mean, over them both
  two(1e4); seen(0.1, 1, false, () => { const t = partHeadline(by('P')); assert.equal(word(t), 'mean', t); assert.match(whenTip(t), /^mean: over the cycle of .*20 MHz.* and .*10 kHz$/); });
});

test('the moment a bench is paused at is said only where something is seen to move', async () => {
  const { momentSaid } = await import('../../src/ui/drives.js');
  withRead('detector', 1); seen(0.62, 1, true, () => assert.equal(momentSaid(), '0.62 s'));
  withRead('detector', 1000); seen(0.62, 1, true, () => assert.equal(momentSaid(), '')); seen(2.5e-4, 1e-3 / 4, true, () => assert.equal(momentSaid(), '0.25 ms'));
});

test('a photodiode dark for part of a chop reads 0 W, now, in that part; one dark all through says no beam reaches it', () => {
  const pds = () => E.ST.project.elements.filter(e => e.type === 'detector');
  // (from the dark part first, with no lit moment seen; then after a lit one)
  for (const order of [[0.7, 0.8], [0.2, 0.7]]) {
    file('../../../demos/lockin-absorption.jekray');
    for (const at of order) seen(at / 1000, 1 / 4000, false, () => { for (const el of pds()) { const t = partHeadline(el); assert.match(t, at < 0.5 ? /^0\.\d+ mW on it, now/ : /^0 mW on it, now/, el.name + ' at ' + at); } });
  }
  // moved out of the beam: dark at every moment
  file('../../../demos/lockin-absorption.jekray', p => { for (const e of p.elements) if (e.name === 'Reference detector') { e.x += 300; e.y += 300; } });
  for (const at of [0.2, 0.7]) seen(at / 1000, 1 / 4000, false, () => assert.equal(partHeadline(pds().find(e => e.name === 'Reference detector')), 'No beam reaches it \u00b7 0 mW on it'));
});
