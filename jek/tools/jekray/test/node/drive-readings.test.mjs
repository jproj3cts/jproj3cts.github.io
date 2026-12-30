/* What a photodiode reads where drives move its light, and what is said of it: the ends of its light and output, the tones its
   light has, however quick the drive, a mean called a mean, and nothing read of what is not worked out. Against closed forms:
   an amplitude modulator's light through a cycle is (1 + cos(π V/Vπ))/2, whose harmonics are Bessel functions; an
   interferometer's with a phase in each arm, (1 + cos δ)/2. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), { ELEC, shownNet, shownReading } = await import('../../src/engines/elec.js'), RO = await import('../../src/ui/readouts.js');
const { partHeadline } = await import('../../src/ui/optimise.js');
const { pdSignalAll } = await import('../../src/engines/detector.js'), { fmtHzApart } = await import('../../src/core/format.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js');
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, (what || '') + ': ' + a + ', not ' + b);
const by = id => E.ST.project.elements.find(e => e.id === id);
const file = (path, change = () => {}) => { const p = JSON.parse(readFileSync(new URL(path, import.meta.url))); change(id => p.elements.find(e => e.id === id)); E.EL.loadProject(p); E.TRACE.traceScene(); };
const bench = (name, change) => file('../usersim/files/' + name + '.jekray', change);
/* seen in Live (rate 1) or Slow motion at time t */
const seen = (t, rate, f) => { CLOCK.on = new Map(ELEC.driveAll().map(g => [g.id, null])); CLOCK.rate = rate; CLOCK.slow = rate !== 1; setClockT(t / rate); try { E.TRACE.traceScene(); return f(); } finally { CLOCK.on = null; CLOCK.rate = 1; CLOCK.slow = false; setClockT(0); } };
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
const J = (n, x) => { let s = 0; for (let i = 0; i < 2000; i++) { const a = Math.PI * (i + 0.5) / 2000; s += Math.cos(n * a - x * Math.sin(a)) / 2000; } return s; };
const TURN = 2 * Math.PI / 5;                 // 2 V on a Vπ of 5 V

test('the light’s tones are the modulator’s own and no others, at any speed of its drive (TB-11, TB-12)', () => {
  for (const f of [1, 1e5, 1e6, 5e7]) {
    bench('modulated-beam', el => { el('G').f = f; el('P').bandwidth = 1e12; });
    const S = pdSignalAll(by('P')), amp = n => { const t = S.tones.find(q => Math.abs(q.f / f - n) < 1e-6); return t ? t.amp !== undefined ? t.amp : Math.hypot(t.re, t.im) : 0; }, one = 1e6;        // (nW)
    near(S.dc * one, (1 + J(0, TURN)) / 2 * 1e6, 5, f + ' Hz, mean');
    for (const n of [2, 4, 6]) near(amp(n) * one / (J(n, TURN) * 1e6), 1, 2e-3, f + ' Hz, harmonic ' + n);
    for (const t of S.tones) { const n = Math.round(t.f / f); near(amp(n) * one, n % 2 ? 0 : J(n, TURN) * 1e6, 0.05 + (n % 2 ? 0 : 1e2 * J(n, TURN)), f + ' Hz, harmonic ' + n + ', in nW'); }
  }
});

test('a mean in Live and Slow motion is called one (TB-9)', () => {
  const mean = (1 + J(0, TURN)) / 2;
  bench('modulated-beam', el => { el('G').f = 1000; });
  near(shownReading(by('P')).mw, mean, 1e-4); assert.ok(readout('P').get('Optical power, mean'));
  seen(0.3, 1, () => { near(shownReading(by('P')).mw, mean, 1e-4); assert.ok(readout('P').get('Optical power, mean'), 'Live'); assert.match(partHeadline(by('P')), /on it, mean/); });
  // one that is seen: the moment's own, and not called a mean
  bench('modulated-beam');
  seen(0.1, 1, () => { const v = 2 * Math.sin(2 * Math.PI * 0.1); near(shownReading(by('P')).mw, (1 + Math.cos(Math.PI * v / 5)) / 2, 1e-4); assert.ok(readout('P').get('Optical power')); assert.doesNotMatch(partHeadline(by('P')), /mean/); });
});

/* three-tones: a phase of each generator's sine, π/5 at its peak; two in one arm, the third in the other */
const ends = (p, q) => {                       // the most of sin a + sin b − sin c, a, b, c at p·x, their own time, q·x (null: at theirs)
  let m = 0; for (let i = 0; i < 1e5; i++) { const x = 2 * Math.PI * i / 1e5; m = Math.max(m, Math.sin(p * x) - Math.sin(q * x) + 1); } return m * Math.PI / 5;
};
test('drives of two clocks: the ends of the light and output, clipped only where they are, and kept (TB-24, TB-35)', () => {
  bench('three-tones', el => { for (const g of ['G', 'H', 'K']) el(g).amp = 0; });
  const rest = shownNet(by('Photodiode')).mw, phi = Math.acos(2 * rest - 1);
  bench('three-tones', el => { el('K').f = 2000; });
  const d = ends(1, 2), lo = (1 + Math.cos(Math.min(Math.PI, phi + d))) / 2, hi = phi - d <= 0 ? 1 : (1 + Math.cos(phi - d)) / 2;
  const one = shownNet(by('Photodiode')), two = shownNet(by('Photodiode 2'));
  near(one.span.mw[0], lo, 2e-4, 'its light, least'); near(one.span.mw[1], hi, 2e-4, 'most');
  near(two.span.mw[0], 0, 1e-4, 'the other port, least'); near(two.span.mw[1], 1 - lo, 2e-4, 'most'); assert.ok(two.span.mw[0] >= 0);
  // the second goes to 8.8 V of 10: nothing is clipped. The first touches 10 V by its dark current alone, and is worked out all the same
  near(two.V, two.mw * 10, 1e-3); near(one.V, one.mw * 10, 1e-3); assert.ok(!one.off && !two.off);
  assert.ok(!readout('Photodiode 2').note || !/clips|not worked out/.test(readout('Photodiode 2').note));
  const t0 = performance.now(); for (let i = 0; i < 20; i++) shownNet(by('Photodiode'));
  assert.ok((performance.now() - t0) / 20 < 60, 'asked again: ' + ((performance.now() - t0) / 20).toFixed(1) + ' ms');
});

test('an output held at its limit swings to it and no further (TB-36)', () => {
  bench('three-tones', el => { el('H').f = 1400; el('K').f = 1700; });
  const s = shownNet(by('Photodiode')).span.V;
  assert.ok(s[1] <= 10 && s[1] > 9.99 && s[0] >= 0.99 && s[0] < 1.05, JSON.stringify(s));
  // well past it: 2 mW on 10 V/mW, held at 10 V
  bench('three-tones', el => { el('Laser').power = 2; el('K').f = 2000; });
  const v = shownNet(by('Photodiode'));
  near(v.span.V[1], 10, 2e-3, 'held'); assert.ok(v.V < v.mw * 10 - 0.5 && v.V < 10, 'its mean is of the held wave: ' + v.V);
});

test('light that is not worked out is not read in any view (TB-37)', () => {
  bench('three-tones');
  const none = () => { const R = shownNet(by('Photodiode')); assert.ok(Number.isNaN(R.mw) && Number.isNaN(R.V) && /drives/.test(R.off), JSON.stringify(R)); assert.ok(!JSON.stringify(readout('Photodiode').rows).match(/\d+(\.\d+)? (mW|V)"/), JSON.stringify(readout('Photodiode').rows)); };
  none(); seen(0.1, 1, none); seen(1e-4, 1e-4, none);
});

test('tones close together are told apart (TB-15)', () => {
  const L = [1, 19999999, 2e7, 20000001];
  assert.equal(new Set(L.map(f => fmtHzApart(f, L))).size, 4); assert.equal(fmtHzApart(1000, [1000, 2000]), '1 kHz');
});

test('an upconverting horn gives the power its drive makes (TB-14)', () => {
  file('../../../demos/mm-wave-heterodyne.jekray');
  const horn = E.ST.project.elements.find(e => e.mmw && e.mmw.tx === 'up');
  assert.ok(horn, 'the feed horn');
  // 1 V of amplitude into 50 Ω is 10 mW, 2.512 mW after its 6 dB
  const said = readout(horn.id).get('Power in the beam');
  near(parseFloat(said), 10 * Math.log10(10) - horn.mmw.cl, 0.02, said); assert.match(said, /from its IF drive/);
});

test('a chopper too quick to be seen stands open in Live, as in Steady state, also where it was last seen shut (TB-39)', () => {
  const at = f => E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 633, power: 1 },
    { type: 'chopper', id: 'C', name: 'C', x: 0, y: 0, angle: 0, f, duty: 50, phase: 0 }, { type: 'detector', id: 'P', name: 'P', x: 100, y: 0, angle: 180, length: 10 }], fibres: [] });
  const lit = () => E.TRACE.lastTrace.beams.filter(b => b.endEl === 'P').length;
  at(0.5); E.TRACE.traceScene(); const open = lit(); assert.ok(open > 0);
  seen(1.5, 1, () => { assert.equal(lit(), 0, 'shut in the second half of its 2 s'); by('C').f = 500; E.TRACE.traceScene(); assert.equal(lit(), open, 'quick: open'); near(shownReading(by('P')).mw, 0.5, 2e-3, 'its mean read'); });
});

test('a phase modulator’s own drive makes no beats on a photodiode, straight on or past an interferometer of equal arms (TB-12)', () => {
  const S = { type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.5, wavelength: 1064, pol: 's', power: 1 }, P = o => ({ type: 'detector', id: 'P', name: 'P', length: 20, bandwidth: 1e12, ...o });
  const arms = [{ type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 25, mode: 'npbs', reflect: 50 }, { type: 'mirror', id: 'A', name: 'A', x: 100, y: 0, angle: 180, length: 25 }, { type: 'mirror', id: 'C', name: 'C', x: 0, y: 100, angle: 270, length: 25 }];
  for (const beta of [0.5, 1.08, 2]) for (const [what, more] of [['straight', [P({ x: 100, y: 0, angle: 180 })]], ['arms', [...arms, P({ x: 0, y: -60, angle: 90 })]]]) {
    E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, fibres: [], elements: [S, { type: 'eom', id: 'M', name: 'M', x: -50, y: 0, angle: 0, length: 10, emode: 'phase', fm: 20, beta, bias: 0, loss: 0 }, ...more] });
    E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
    const q = pdSignalAll(by('P')), most = Math.max(0, ...q.tones.map(t => t.amp ?? Math.hypot(t.re, t.im)));
    assert.ok(E.TRACE.lastTrace.beams.filter(b => b.endEl === 'P').length > 3 && q.dc > 1e-4, what + ': light on it, ' + q.dc);
    assert.ok(most < 5e-6, what + ', depth ' + beta + ': ' + 1e6 * most + ' nW of 1 mW');
  }
});

test('light that comes to a photodiode one way in many sidebands is summed by its shape: as every arrival’s field added point by point', async () => {
  const { arrivalField, faceArrivals } = await import('../../src/engines/fibre-face.js'), { feetOf } = await import('../../src/engines/face-sum.js');
  // two arms, one tilted for fringes, past a modulator; the detector small enough to cut the light, off its centre
  for (const qpd of [false, true]) {
    E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, fibres: [], elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.5, wavelength: 1064, pol: 's', power: 1 },
      { type: 'eom', id: 'M', name: 'M', x: -50, y: 0, angle: 0, length: 10, emode: 'phase', fm: 700, beta: 1, bias: 0, loss: 0 }, { type: 'cube', id: 'B', name: 'B', x: 0, y: 0, angle: 0, size: 25, mode: 'npbs', reflect: 50 },
      { type: 'mirror', id: 'A', name: 'A', x: 130, y: 0, angle: 180.01, length: 25 }, { type: 'mirror', id: 'C', name: 'C', x: 0, y: 100, angle: 270, length: 25 }, { type: 'detector', id: 'P', name: 'P', x: 0.2, y: -60, angle: 90, length: 1.2, bandwidth: 1e12, qpd, gap: 0 }] });
    E.TRACE.setLastTraceKey(null); E.TRACE.traceScene();
    const all = faceArrivals(by('P')), F = feetOf(all), n = 600, a = 0.6, h = 2 * a / n, fos = [...new Set(all.map(A => A.fo))];
    assert.ok(F.feet.length < all.length / 3, F.feet.length + ' shapes of ' + all.length + ' arrivals');
    all.forEach((A, i) => { for (const [u, v] of [[0.1, 0.2], [-0.3, 0.05]]) { const f = arrivalField(A, u, v), s = arrivalField(F.feet[F.at[i]], u, v), c = F.co[i], w = [c[0] * s[0] - c[1] * s[1], c[0] * s[1] + c[1] * s[0], c[2] * s[0] - c[3] * s[1], c[2] * s[1] + c[3] * s[0]]; f.forEach((x, q) => near(w[q], x, 1e-9 * (1 + Math.hypot(...f)), 'the field')); } });
    const q = pdSignalAll(by('P'));
    let dc = 0, re = 0, im = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const u = -a + (i + 0.5) * h, v = -a + (j + 0.5) * h; if (u * u + v * v > a * a) continue;
      const at = new Map(fos.map(f => [f, [0, 0, 0, 0]])); for (const A of all) { const f = arrivalField(A, u, v), t = at.get(A.fo); for (let k = 0; k < 4; k++) t[k] += f[k]; }
      for (const [f, e] of at) { dc += e[0] * e[0] + e[1] * e[1] + e[2] * e[2] + e[3] * e[3]; const g = at.get(f + 7e8); if (g) for (const k of [0, 2]) { re += e[k] * g[k] + e[k + 1] * g[k + 1]; im += e[k + 1] * g[k] - e[k] * g[k + 1]; } }
    }
    const w = all[0].b.lmw * h * h, t = q.tones.find(x => Math.abs(x.f - 7e8) < 1);
    near(q.dc, dc * w, 2e-3 * dc * w, 'its mean'); assert.ok(t.amp > 1e-3 * q.dc, 'a beat: arms 60 mm apart'); near(t.amp, 2 * w * Math.hypot(re, im), 5e-3 * t.amp, 'its beat at the drive');
  }
});

test('light through choppers and a modulator at unrelated frequencies swings from nothing to all that can pass, and no further', () => {
  const chop = (id, x, f) => ({ type: 'chopper', id, name: id, x, y: 0, angle: 0, f, duty: 50, phase: 0 }), P = bandwidth => ({ type: 'detector', id: 'P', name: 'P', x: 200, y: 0, angle: 180, length: 10, material: 'custom', resp: 1, gain: 1000, vmax: 100, bandwidth });
  const lay = (parts, bandwidth) => { E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, fibres: [], elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 1064, pol: 's', power: 1 }, ...parts, P(bandwidth)] }); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); return shownReading(by('P')).span; };
  const M = { type: 'eom', id: 'M', name: 'M', x: 100, y: 0, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, fm: 30, beta: 1.08 }, most = (1 + Math.sin(1.08)) / 2;
  let s = lay([chop('A', 0, 1), chop('B', 50, Math.SQRT2)], 1e12); near(s.mw[0], 0, 1e-9, 'two choppers, least'); near(s.mw[1], 1, 2e-4, 'most of 1 mW'); assert.ok(!s.mw.most);
  s = lay([chop('A', 0, 1), chop('B', 50, 1000), M], 1e12); near(s.mw[0], 0, 1e-9, 'and a modulator, least'); near(s.mw[1], most, 2e-3, 'most'); assert.ok(!s.mw.most);
  // (behind 1 MHz the modulator's swing is J1's and the harmonics' after a pole: a thirtieth of it, about a mean of a half)
  s = lay([chop('A', 0, 1), chop('B', 50, 1000), M], 1e6); near(s.V[1], 0.5 + J(1, 1.08) / Math.hypot(1, 30), 2e-3, 'its volts'); near(s.mw[1], most, 2e-3, 'its light as before');
});

test('a laser whose power is driven is drawn against the most it comes to, not against itself at the moment (TB-51)', () => {
  const { lasersMost } = ELEC, tab = () => E.ST.project.tab, load = (f, amp, offset) => { E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'S', name: 'S', x: -100, y: 0, angle: 0, gauss: true, w0: 0.3, wavelength: 1064, power: 2, modk: 20, ext: true }, { type: 'detector', id: 'P', name: 'P', x: 100, y: 0, angle: 180, length: 10 },
    { type: 'elec', kind: 'sig', id: 'G', name: 'G', x: 0, y: 90, wave: 'sine', f, amp, offset }], fibres: [{ a: ['G', 0], b: ['S', 0], wire: true }] }); E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); };
  load(1, 5, 0);
  // 20% a volt, 5 V about nothing: from none to twice the 2 mW
  assert.equal(lasersMost(tab()).length, 0, 'Steady state');
  for (const t of [0.1, 0.25, 0.7, 0.74]) seen(t, 1, () => { const L = lasersMost(tab()); assert.equal(L.length, 1); near(L[0][1], 4, 1e-9, 'at ' + t + ' s'); near(E.TRACE.lastTrace.srcMw.S, 2 * Math.max(0, 1 + Math.sin(2 * Math.PI * t)), 1e-6, 'the laser then'); });
  load(1e6, 5, 0); seen(0.1, 1, () => assert.equal(lasersMost(tab()).length, 0, 'too quick to be seen: at its mean'));
});
test('a lens no light reaches gives its focal length at its own tab’s laser (TB-54)', async () => {
  const { partNm } = await import('../../src/engines/part-light.js');
  E.EL.loadProject({ format: 'jekray', version: 1, fibres: [], benches: [{ id: 'b1', name: 'A', view: { cx: 0, cy: 0, scale: 4 } }, { id: 'b2', name: 'B', view: { cx: 0, cy: 0, scale: 4 } }], tab: 'b1', elements: [{ type: 'source', id: 'S', name: 'S', x: 0, y: 0, angle: 0, wavelength: 1064, bench: 'b1' }, { type: 'source', id: 'T', name: 'T', x: 0, y: 0, angle: 0, wavelength: 633, bench: 'b2' }, { type: 'lens', id: 'L', name: 'L', x: 0, y: 80, angle: 0, bench: 'b2' }, { type: 'lens', id: 'M', name: 'M', x: 0, y: 80, angle: 0, bench: 'b1' }] });
  assert.deepEqual([partNm(by('L')), partNm(by('M'))], [633, 1064]);
});
test('a modulator’s light swings between the ends its law gives, to nine digits, with nothing else on the bench', async () => {
  E.EL.loadProject({ format: 'jekray', version: 1, light: { rays: false, envelope: true, field: false }, elements: [{ type: 'source', id: 'L', name: 'L', x: -50, y: 0, angle: 0, wavelength: 1064, gauss: true, w0: 0.3, z0: 50, power: 1, pol: 's' }, { type: 'eom', id: 'M', name: 'M', x: 0, y: 0, angle: 0, length: 10, emode: 'amplitude', vpi: 5, bias: 90, beta: 0, ext: true }, { type: 'detector', id: 'P', name: 'P', x: 50, y: 0, angle: 180, length: 10, bandwidth: 1e6 }, { type: 'elec', kind: 'sig', id: 'G', name: 'G', x: 0, y: 100, wave: 'sine', f: 5000, amp: 2 }], fibres: [{ a: ['G', 0], b: ['M', 0], wire: true }] });
  E.TRACE.setLastTraceKey(null); E.TRACE.traceScene(); const R = (await import('../../src/engines/elec.js')).shownReading(by('P')).span.mw, s = Math.sin(0.4 * Math.PI);
  near(R[0], (1 - s) / 2, 1e-9, 'least'); near(R[1], (1 + s) / 2, 1e-9, 'most');
});
