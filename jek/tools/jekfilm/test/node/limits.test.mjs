/* The limits of Make it that are a person's own: given, over wavelengths of their own, left out, or asked for (T min, R at λ₀),
   on the page's rows, the yield, the note, the PDF and the CSV; what the design gives judged by a stack calculation of the
   test's own, square on, on a substrate of one index. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmSpec, filmText, normFilm } from '../../../shared/core/film.js';
import { drawingNote, filmYield, makeLimits, normMake, setLimit, setLimitBand, useLimit } from '../../../shared/core/film-make.js';
import { filmTolerance } from '../../../shared/core/film-tol.js';
import { filmSpecRecs } from '../../../shared/io/film-pages.js';

function R(S, ns, nm) {
  let E = [1, 0], H = [ns, 0];
  for (const L of S.slice().reverse()) { const d = 2 * Math.PI * L.n * L.d / nm, c = Math.cos(d), s = Math.sin(d); [E, H] = [[E[0] * c - H[1] * s / L.n, E[1] * c + H[0] * s / L.n], [H[0] * c - E[1] * s * L.n, H[1] * c + E[0] * s * L.n]]; }
  return 100 * ((E[0] - H[0]) ** 2 + (E[1] - H[1]) ** 2) / ((E[0] + H[0]) ** 2 + (E[1] + H[1]) ** 2);
}
const over = (S, a, b) => Array.from({ length: 4001 }, (_, i) => R(S, 1.52, a + (b - a) * i / 4000)), most = v => Math.max(...v), least = v => Math.min(...v), mean = v => (v.reduce((x, y) => x + y, 0) - (v[0] + v[v.length - 1]) / 2) / (v.length - 1);
const S = [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }], base = { spec: { lo: 450, hi: 650, design: 532, sub: { n: 1.52 } }, layers: S };
const film = (make, spec) => normFilm({ ...base, spec: { ...base.spec, ...spec }, make }), rows = f => makeLimits(f, filmSpec(f), f.make), by = f => Object.fromEntries(rows(f).map(r => [r.key, r]));

test('a file without the new fields is the file it was; what is no limit, band or yes or no is passed over', () => {
  assert.deepEqual(Object.keys(film({}).make).sort(), ['durability', 'limits', 'splitTol', 'witness']); assert.deepEqual(rows(film({})).map(r => r.key), ['mean', 'max', 'tmean']);
  const m = normMake({ bands: { max: [700, 600], mean: [500], tmin: 'x', 'no key': [1, 2], min: [5, 1e9] }, use: { mean: false, lam: true, tmin: 'yes' } });
  assert.deepEqual([m.bands, m.use], [{ max: [600, 700], min: [100, 20000] }, { mean: false, lam: true }]);
  const f = film({ limits: { lam: 0.2 }, bands: { max: [500, 560] }, use: { lam: true, tmean: false } }); assert.deepEqual(normFilm(JSON.parse(filmText(f))), f, 'and they are kept in the file');
});
test('each limit judged over the wavelengths it has: its own, inside the band or outside it, the band’s, or λ₀ alone', () => {
  const f = film({ bands: { max: [500, 560], mean: [700, 800], tmean: [532, 532] }, use: { tmin: true, lam: true } }), g = by(f), near = (a, b, t, m) => assert.ok(Math.abs(a - b) < t, m + ': ' + a + ' against ' + b);
  near(g.max.design, most(over(S, 500, 560)), 1e-4, 'the largest over 500–560'); near(g.mean.design, mean(over(S, 700, 800)), 1e-4, 'the mean over 700–800');
  near(g.tmean.design, 100 - R(S, 1.52, 532), 1e-9, 'T at one wavelength'); near(g.tmin.design, 100 - most(over(S, 450, 650)), 1e-4, 'T min over the band'); near(g.lam.design, R(S, 1.52, 532), 1e-9, 'R at λ₀');
  assert.deepEqual([g.max, g.mean, g.tmean, g.tmin, g.lam].map(r => r.where), ['500–560 nm', '700–800 nm', '532 nm', '450–650 nm', '532 nm']);
  for (const r of Object.values(g)) assert.ok(r.auto && r.ok, r.label + ': its automatic limit is one that the design meets');
  // the other targets have R at λ₀ too, on the side they want it
  for (const [spec, want] of [[{ target: 'hr' }, 'ge'], [{ target: 'edge', edge: 600, passBelow: true }, 'le'], [{ target: 'edge', edge: 600, passBelow: false }, 'ge']]) assert.equal(by(film({ use: { lam: true } }, spec)).lam.op, want);
  const s = by(film({ use: { lamlo: true, lamhi: true }, splitTol: 4 }, { target: 'split', R: 30 })); assert.deepEqual([s.lamlo.op, s.lamlo.value, s.lamhi.op, s.lamhi.value], ['ge', 26, 'le', 34]);
});
test('a limit left out is asked of nobody: not in the rows, the note, the pages, nor the yield; put back it is automatic again', () => {
  const f = film({ limits: { max: 0.5 } }), m = f.make;
  useLimit(m, 'mean', false); useLimit(m, 'tmean', false); assert.deepEqual(rows(f).map(r => [r.key, r.auto]), [['max', false]]); assert.equal(drawingNote(f, filmSpec(f), m).length, 3);
  setLimit(m, 'mean', 0.2); assert.deepEqual(rows(f).map(r => r.key), ['mean', 'max'], 'one given is one asked for');
  setLimitBand(m, 'max', [500, 520]); useLimit(m, 'max', false); useLimit(m, 'max', true); const r = by(f).max; assert.ok(r.auto && !r.own, 'its value and its wavelengths went with it');
});
test('the yield counts each run over the limits’ own wavelengths, only those in use, whichever are set', () => {
  const f = film({ limits: { max: 0.9, tmin: 99, lam: 0.4 }, bands: { max: [520, 620] }, use: { mean: false, tmin: true, lam: true, tmean: false } }), s = filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 3, runs: 60 }), Y = filmYield(T.stacks, f, s, f.make);
  const pass = T.stacks.map(L => [most(over(L, 520, 620)) <= 0.9, 100 - most(over(L, 450, 650)) >= 99, R(L, 1.52, 532) <= 0.4]);
  assert.deepEqual(Y.rows.map(r => [r.key, r.pass]), ['max', 'tmin', 'lam'].map((k, i) => [k, pass.filter(p => p[i]).length])); assert.equal(Y.pass, pass.filter(p => p.every(Boolean)).length);
  assert.ok(Y.pass > 0 && Y.pass < 60 && new Set(Y.rows.map(r => r.pass)).size > 1, 'a test that tells them apart: ' + Y.rows.map(r => r.pass));
});
test('the note, the pages and the CSV give each limit its own wavelengths and say which are automatic', async () => {
  globalThis.document = undefined;
  const { filmCsv } = await import('../../src/io/files.js'), { filmDataSet } = await import('../../src/io/film-data.js');
  class Page { constructor() { this.t = []; this.l = []; } fillText(t) { this.t.push(t); } beginPath() { this.p = []; } moveTo(x) { this.p.push(x); } lineTo(x) { this.p.push(x); } setLineDash(d) { this.d = d; } stroke() { if (this.d && this.d.length) this.l.push(this.p); } fillRect() {} }
  const f = film({ limits: { max: 0.9 }, bands: { max: [500, 800] }, use: { lam: true, tmean: false } }), note = drawingNote(f, filmSpec(f), f.make);
  assert.ok(note.some(l => /^mean ρ\(λ\) ≤ [\d.]+ %, 450 nm ≤ λ ≤ 650 nm, AOI 0°, mean of s and p \(automatic limit\)$/.test(l)), note.join('\n')); assert.ok(note.includes('ρ(λ) ≤ 0.9 %, 500 nm ≤ λ ≤ 800 nm, AOI 0°, mean of s and p')); assert.ok(note.some(l => /^ρ\(λ\) ≤ [\d.]+ %, λ = 532 nm, AOI/.test(l)));
  const pages = filmSpecRecs(Page, f, {}), t = pages[0].t; for (const w of ['500–800 nm', '532 nm', 'automatic']) assert.ok(t.includes(w), w); assert.equal(t.filter(w => w === 'automatic').length, 2); assert.ok(t.join(' ').includes('Automatic: no limit was given') && t.join(' ').includes('over 450–800 nm at 0°'));
  assert.ok(pages[1].l.flat().every(x => x > 40 && x < 300), 'the limit’s line stays inside its plot'); assert.ok(!filmSpecRecs(Page, film({ limits: { mean: 1, max: 2, tmean: 9 } }), {})[0].t.includes('automatic'));
  const csv = filmCsv(f).split('\r\n'); assert.ok(csv.some(l => /^R max,500–800 nm,≤ 0\.9,given,/.test(l)) && csv.some(l => /^R at λ₀,532 nm,≤ [\d.]+,automatic,/.test(l)), csv.slice(-5).join('|'));
  const tab = filmDataSet(f).items.find(i => i.name === 'limits').cols; assert.deepEqual(tab.map(c => c.values.length), [3, 3, 3, 3, 3, 3, 3, 3]); assert.deepEqual(tab.find(c => c.name === 'automatic').values, [1, 0, 1]);
  assert.ok(filmSpecRecs(Page, film({ use: { mean: false, max: false, tmean: false } }), {})[0].t.includes('No limits are given.'));
});
