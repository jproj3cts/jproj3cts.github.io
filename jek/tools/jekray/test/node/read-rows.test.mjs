/* What a part's Readout, the Bench panel and the line under a part's name say of what they read: each figure there is, in
   words that fit it (test/usersim/SPEED-BUGS.md, SP-274 on). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openBench, engine } from '../../headless.mjs';

const E = await engine(), RO = await import('../../src/ui/readouts.js');
const demo = name => JSON.parse(readFileSync(new URL('../../../demos/' + name + '.jekray', import.meta.url)));
const LIGHT = { rays: { rays: true, envelope: false, field: false }, gauss: { rays: false, envelope: true, field: false }, field: { rays: false, envelope: false, field: true } };
const open = async (bench, light) => { const B = await openBench({ format: 'jekray', version: 1, ...bench, ...(light ? { light: LIGHT[light] } : {}) }); B.trace(); return B; };
const by = id => E.ST.project.elements.find(e => e.id === id);
const near = (got, want, tol, what) => assert.ok(Math.abs(got / want - 1) < tol, `${what}: ${got}, by hand ${want}`);
const SRC = { type: 'source', id: 'S', name: 'S', x: -60, y: 0, angle: 0, wavelength: 633, width: 4, rays: 9, power: 1, pol: 's' };
const SCREEN = { type: 'screen', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 20 };

test('the f/number of a lamp that spreads is that of its own cone where it comes to its focus (SP-278)', async () => {
  await open(demo('czerny-turner'), 'rays');
  const rows = Object.fromEntries(RO.benchReadout()[0]), L = E.TRACE.lastTrace;
  // its green line's rays as they land on the detector: the angle between the outermost two
  const at = L.screens.D.filter(q => Math.abs(q.nm - 546.1) < 0.01).map(q => Math.asin(q.dly)), half = (Math.max(...at) - Math.min(...at)) / 2;
  near(parseFloat(rows['Working f/number'].slice(2)), 1 / (2 * Math.tan(half)), 0.01, 'f/number');
  near(rows['Working NA'], Math.sin(half), 0.01, 'NA');
  // a 5 degree fan at twice a lens's focal length comes back together at the same angle, or at what an iris at the lens lets by
  const relay = more => ({ elements: [{ ...SRC, x: -200, width: 0.1, divergence: 5 }, { type: 'mask', id: 'L', name: 'L', x: 0, y: 0, angle: 0, length: 25.4, ideal: 'lens', amp: '1', delay: '-(sqrt(r^2+100^2)-100)/lambda' }, { ...SCREEN, x: 200 }, ...more] });
  await open(relay([]), 'rays');
  near(E.TRACE.lastTrace.systems[E.ST.project.tab].fnum, 1 / (2 * Math.tan(2.5 * Math.PI / 180)), 0.02, 'one to one');
  await open(relay([{ type: 'stop', id: 'I', name: 'I', x: -5, y: 0, angle: 0, aperture: 4 }]), 'rays');
  near(E.TRACE.lastTrace.systems[E.ST.project.tab].fnum, 200 / (4 * 200 / 195), 0.02, 'through a 4 mm iris');
  // parallel light: as before, the focal length over the beam's width
  await open({ elements: [SRC, { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: null }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] }, SCREEN] }, 'rays');
  const s = E.TRACE.lastTrace.systems[E.ST.project.tab];
  near(s.fnum, s.efl / 4, 1e-6, 'parallel light');
});

/* a part's Readout as its panel has it: [rows, the words under them] */
function readout(id) {
  // (a screen's and a mirror's are in two: the main figures above the Readout's tabs, the rest on the tab Figures)
  const el = by(id), kinds = !el ? ['bench'] : el.type === 'screen' || el.type === 'mirror' && !el.mmw ? ['main', 'screen'] : [el.type], rows = [], notes = [];
  for (const kind of kinds) {
    const box = { childNodes: [], style: {}, dataset: { readout: kind }, replaceChildren() {} };
    try { RO.updateReadoutsIn({ querySelectorAll: () => [box] }, el); } catch (err) { if (!box._sig) throw err; }
    const [r, n] = JSON.parse(box._sig); rows.push(...r); if (n) notes.push(n);
  }
  const note = notes.join(' ');
  return { rows, note, get: n => (rows.find(r => r[0] === n) || [])[1] };
}
const LENS = { type: 'lens', id: 'L', name: 'L', x: 0, y: 0, angle: 0, diameter: 25.4, surfaces: [{ R: 51.5 }, { R: null }], gaps: [3.6], materials: [{ glass: 'N-BK7' }] };

test('in Rays a screen gives the wavefront error, the round trip and each colour (SP-316)', async () => {
  await open({ elements: [{ ...SRC, lines: [500] }, LENS, { ...SCREEN, x: 80 }] }, 'rays');
  const st = (await import('../../src/engines/screen-stats.js')).screenStats(by('D')), R = readout('D');
  assert.ok(st.wfRMS > 0 && st.wfPV > st.wfRMS);
  near(parseFloat(R.get('Wavefront RMS')), st.wfRMS / (st.nm * 1e-6), 1e-3, 'the wavefront error, in waves');
  assert.match(R.get('Wavefront P\u2013V'), /\u03bb/);
  assert.match(R.note, /Wavefront error is/);
  assert.ok(R.get('633 nm') && R.get('500 nm') && R.get('Colour spread'), 'its colours');
  // light round two half mirrors 100 mm apart
  const half = (id, x) => ({ type: 'mirror', id, name: id, x, y: 0, angle: id === 'A' ? 0 : 180, length: 25, reflect: 50 });
  await open({ elements: [SRC, half('A', -50), half('B', 50), SCREEN] }, 'rays');
  const T = readout('D');
  near(parseFloat(T.get('Round-trip path')), 200, 1e-6, 'round trip');
  near(parseFloat(T.get('Free spectral range')), 299.792458 / 200, 1e-3, 'free spectral range, GHz');
});

test('a screen lists every colour that reaches it, each column in one unit (SP-288)', async () => {
  const nms = [450, 480, 510, 540, 570, 600, 650];
  await open({ elements: [{ ...SRC, lines: nms }, LENS, { ...SCREEN, x: 98.6 }] }, 'rays');
  const rows = readout('D').rows.filter(r => /^\d+ nm$/.test(r[0])).map(r => r[1]);
  assert.equal(rows.length, nms.length + 1, rows.join('; '));
  for (const k of [0, 1]) assert.equal(new Set(rows.map(t => t.split(' RMS at ')[k].split(' ')[1])).size, 1, 'one unit: ' + rows.join('; '));
  // a filter's, one a colour of the bench
  await open({ elements: [{ ...SRC, lines: nms }, { type: 'filter', id: 'F', name: 'F', x: 0, y: 0, angle: 0, length: 25 }, SCREEN] }, 'rays');
  assert.equal(readout('F').rows.filter(r => /through$/.test(r[1])).length, nms.length + 1);
});

test('a screen near a focus says the spot with the lens’s aberration in, and where the beam is narrowest with it (SP-306, SP-317)', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js'), { lostAberration } = await import('../../src/engines/aberration.js'), { screenStats } = await import('../../src/engines/screen-stats.js');
  const fast = { ...LENS, surfaces: [{ R: 51.5 }, { R: -51.5 }] }, at = async x => { await open({ elements: [{ ...SRC, width: 10, gauss: true, w0: 5, z0: 0 }, fast, { ...SCREEN, x }] }, 'gauss'); return { st: screenStats(by('D')), lost: lostAberration(by('D')) }; };
  const A = await at(51.2), said = partHeadline(by('D')), note = readout('D').note;
  assert.ok(A.lost.ratio > 3, 'the aberration is most of it');
  const [, tiny, wide] = /spot ([\d.]+) µm RMS, about ([\d.]+) µm with L’s aberration/i.exec(said) || assert.fail(said);
  near(+tiny * A.lost.ratio, +wide, 0.05, 'the spot with it');
  const [, off, w] = /narrowest about ([\d.]+) (?:mm|µm) before this screen, w about ([\d.]+) µm/.exec(note) || assert.fail(note);
  assert.ok(+off > 0 && +w > 0);
  // the screen put there: the beam is narrower than either side of it, and as wide as was said
  const x = 51.2 + A.lost.focus.at, wide3 = [];
  for (const d of [-0.1, 0, 0.1]) { const B = await at(x + d); wide3.push(B.st.beam.w * B.lost.ratio); }
  assert.ok(wide3[1] < wide3[0] && wide3[1] < wide3[2], wide3.join(', '));
  near(A.lost.focus.w, wide3[1], 0.05, 'its width there, mm');
  // a gentle lens says nothing of it
  await open({ elements: [{ ...SRC, gauss: true, w0: 0.5, z0: 0 }, fast, { ...SCREEN, x: 51.2 }] }, 'gauss');
  assert.doesNotMatch(partHeadline(by('D')), /aberration/); assert.doesNotMatch(readout('D').note, /narrowest/);
});

test('a trace of another light model is not read as of this one (SP-305, SP-281)', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js');
  await open({ elements: [{ ...SRC, gauss: true, w0: 1 }, LENS, SCREEN] }, 'field');
  assert.match(partHeadline(by('D')), /^(The field here is being worked out|Beam radius w)/);      // (the field's own figures, a worker's to work out)
  E.EL.setLightMode('rays');                    // (its trace not in yet)
  assert.equal(partHeadline(by('D')), 'Its light is being traced\u2026');
  for (const id of ['D', null]) { const R = readout(id); assert.deepEqual(R.rows, [['Light', 'being traced\u2026']]); }
  assert.match(partHeadline(by('L')), /^f /, 'a lens’s focal length waits for no light');
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
  assert.match(partHeadline(by('D')), /^Spot/); assert.ok(readout('D').get('Rays hitting')); assert.ok(+readout(null).get('Rays from sources') > 0);
});

test('the field from before a part was let go of is not drawn once another light has been chosen (SP-283)', async () => {
  const HV = await import('../../src/ui/heavy.js'), { popState } = await import('../../src/engines/beam-tree.js');
  await open({ elements: [{ ...SRC, gauss: true, w0: 1 }, LENS, SCREEN] }, 'field');
  const R = popState.result = {}; popState.key = 'before'; popState.of = { R, beams: [], held: true, parts: E.ST.project.elements.slice() };
  HV.heavyLook(); assert.equal(HV.popHeld('after'), true, 'let go of, the last field stays until the new one is in');
  E.EL.setLightMode('rays'); HV.heavyLook(); E.EL.setLightMode('field'); HV.heavyLook();
  assert.equal(HV.popHeld('after'), false);
  Object.assign(popState, { key: '', result: null, of: null });
});

test('a detector and a screen that some of the rays miss say how many their reading is counted from (SP-303)', async () => {
  const { partHeadline } = await import('../../src/ui/optimise.js');
  const src = { ...SRC, gauss: true, w0: 1, width: 4, rays: 11, pattern: 'grid' }, det = len => ({ type: 'detector', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: len });
  for (const part of [det(3.6), { ...SCREEN, length: 3.6 }]) {
    await open({ elements: [src, part] }, 'rays');
    const sent = E.TRACE.lastTrace.rayN.S, here = new Set(E.TRACE.lastTrace.screens.D.filter(t => !t.chief).map(t => t.id)).size;
    assert.ok(here < sent, 'the outer rays miss it');
    assert.match(partHeadline(by('D')), new RegExp(', counted from ' + sent + ' rays'));
    assert.match(readout('D').rows.find(r => /^(Optical power|Power received)/.test(r[0]))[1], new RegExp(', counted from ' + sent + ' rays'));
    await open({ elements: [src, { ...part, length: 20 }] }, 'rays');
    assert.doesNotMatch(partHeadline(by('D')), /counted from/, 'every ray there');
    await open({ elements: [src, part] }, 'gauss');
    assert.doesNotMatch(partHeadline(by('D')), /counted from/, 'read from the beam');
  }
});
test('in Rays the rows of a screen\u2019s binned profile, which adds fields, are named so (SP-282)', async () => {
  const arms = [{ ...SRC, gauss: true, w0: 1, rays: 5 }, { type: 'cube', id: 'b', name: 'BS', x: 0, y: 0, angle: 0, size: 20, split: 50 }, { type: 'mirror', id: 'm', name: 'A', x: 50, y: 0, angle: 180, length: 20 },
    { type: 'mirror', id: 'n', name: 'B', x: 0, y: 50, angle: 270, length: 20 }, { ...SCREEN, x: 0, y: -50, angle: 90 }];
  const names = async light => { await open({ elements: arms }, light); return readout('D').rows.map(r => r[0]).filter(n => /^(Fringe|Interference)/.test(n)); };
  const r = await names('rays'), g = await names('gauss');
  assert.ok(r.length && r.every(n => n.endsWith(', of its profile')), String(r));
  assert.ok(g.length && !g.some(n => /profile/.test(n)), String(g));
});
test('a screen\u2019s centroid on the bench has its height (SP-300)', async () => {
  for (const light of ['rays', 'gauss']) {
    await open({ elements: [{ ...SRC, gauss: true, w0: 1, z: 53, y: 2 }, { ...SCREEN, z: 51 }] }, light);
    assert.equal(readout('D').rows.find(r => r[0] === 'Centroid on the bench')[1], 'X 60, Y 2, Z 53 mm', light);
  }
});
test('small powers are said in a unit that suits them, alike under the name and in the Readout (SP-312)', async () => {
  const { fmtMw } = await import('../../src/core/format.js'), { partHeadline } = await import('../../src/ui/optimise.js');
  assert.deepEqual([0, 1, 0.02, 0.005, 4.0651e-6, 3e-10].map(fmtMw), ['0 mW', '1 mW', '0.02 mW', '5 \u00b5W', '4.065 nW', '0.3 pW']);
  await open({ elements: [{ ...SRC, gauss: true, w0: 1, power: 4.0651e-6 }, { type: 'detector', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 20 }] }, 'gauss');
  assert.match(partHeadline(by('D')), /^4\.065 nW on it/);
  assert.equal(readout('D').rows.find(r => r[0] === 'Optical power')[1], '4.065 nW');
});
test('a number typed with nine figures or more is shown as typed; one worked out, to eight (SP-311)', async () => {
  const { fmtNum } = await import('../../src/core/format.js');
  assert.deepEqual([100.000158, 0.1 + 0.2, 1 / 3, 633, -12.3456789012, 100.000158 * 1e-3 * 1e3].map(fmtNum), ['100.000158', '0.3', '0.33333333', '633', '-12.3456789012', '100.000158']);
});
test('a note on a coarse grid does not ask for more points than there are (SP-309)', async () => {
  const { finerHint, steepHint } = await import('../../src/ui/accuracy.js');
  const s = popN => ({ type: 'source', popN, popSet: true });
  assert.match(finerHint([s(1024)], 'raise'), /most points there are already \(1024\)/);
  assert.match(steepHint(false, [s(1024)], 'raise'), /already \(1024\): narrow the beam there$/);
  assert.equal(finerHint([s(1024), s(512)], 'raise'), 'raise');
});

test('a detector at its limit has no signal to noise, and says so; a bare photodiode, with no limit, has one (SP-67)', async () => {
  const D = { type: 'detector', id: 'D', name: 'D', x: 60, y: 0, angle: 180, length: 10, gain: 1000, vmax: 10 }, S = { ...SRC, gauss: true, w0: 1, width: 2 };
  const row = async (d, s) => { await open({ elements: [{ ...S, ...s }, { ...D, ...d }] }, 'gauss'); return [readout('D').get('Signal to noise'), E.FF.detectorReading(by('D')).snr]; };
  const [below, db] = await row({});
  assert.match(below, /^[\d.]+ dB$/); assert.ok(db > 60);
  assert.deepEqual(await row({ gain: 1e6 }), ['none: at its limit', null]);
  assert.match((await row({ gain: 1e6, diode: true }))[0], /^[\d.]+ dB$/);
  // a fibre photodetector: the same words
  const net = gain => ({ elements: [{ type: 'fcomp', kind: 'laser', id: 'F', name: 'F', x: -40, y: 0, power: 1 }, { type: 'fcomp', kind: 'pd', id: 'P', name: 'P', x: 40, y: 0, gain, vmax: 10 }], fibres: [{ a: ['F', 0], b: ['P', 0] }] });
  await open(net(1000), 'gauss'); assert.match(readout('P').get('Signal to noise'), /dB$/);
  await open(net(1e6), 'gauss'); assert.equal(readout('P').get('Signal to noise'), 'none: at its limit');
});

test('a reading in words is cut to its first words, with all of it kept; a figure keeps every part of itself but the arm', () => {
  const S = RO.readShort;
  assert.deepEqual(S('none: Lens 2 stops the light along the source\u2019s axis'), ['none', 'none: Lens 2 stops the light along the source\u2019s axis']);
  assert.equal(S('collimated: the beam leaves parallel, by the arm Pick-off reflects')[0], 'collimated');
  assert.equal(S('100.2 mm, by the arm Cube passes, then reflects')[0], '100.2 mm');
  assert.equal(S('the Gaussian beams; the Diffraction tab reads the field')[0], 'the Gaussian beams');
  // a figure, a short reading, a number and words with no reason after them are left whole
  for (const v of ['1.234 mW, 100% of what its sources emit', '19.93 dB (saturated from 20 dB)', 'dark: they cancel', 0.12, 'no Gaussian beam reaches the face']) assert.equal(S(v), null, String(v));
});

test('a small number in a box is by its power of ten, not a row of noughts, and reads back as itself', async () => {
  const { fmtBox } = await import('../../src/core/format.js');
  assert.deepEqual([0.000001, 0.00001527, -0.00002, 0.0001, 0, 633, null].map(fmtBox), ['1e-6', '1.527e-5', '-2e-5', '0.0001', '0', '633', '']);
  assert.equal(Number(fmtBox(0.00001527)), 0.00001527);
});
