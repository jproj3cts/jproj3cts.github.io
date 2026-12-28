/* The limits of Make it: those a person gave, over wavelengths of their own or not, and those suggested, asked of nobody till they are taken,
   on the page's rows, the yield, the note, the PDF and the CSV; what the design gives judged by a stack calculation of the
   test's own, square on, on a substrate of one index. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filmSpec, filmText, normFilm } from '../../../shared/core/film.js';
import { allLimits, drawingNote, dropLimit, filmYield, makeLimits, normMake, setLimit, setLimitBand, suggestedLimits, takeLimits, unjudgedWords, wantSplit } from '../../../shared/core/film-make.js';
import { filmTolerance } from '../../../shared/core/film-tol.js';
import { filmSpecRecs } from '../../../shared/io/film-pages.js';

function R(S, ns, nm) {
  let E = [1, 0], H = [ns, 0];
  for (const L of S.slice().reverse()) { const d = 2 * Math.PI * L.n * L.d / nm, c = Math.cos(d), s = Math.sin(d); [E, H] = [[E[0] * c - H[1] * s / L.n, E[1] * c + H[0] * s / L.n], [H[0] * c - E[1] * s * L.n, H[1] * c + E[0] * s * L.n]]; }
  return 100 * ((E[0] - H[0]) ** 2 + (E[1] - H[1]) ** 2) / ((E[0] + H[0]) ** 2 + (E[1] + H[1]) ** 2);
}
const over = (S, a, b) => Array.from({ length: 4001 }, (_, i) => R(S, 1.52, a + (b - a) * i / 4000)), most = v => Math.max(...v), least = v => Math.min(...v), mean = v => (v.reduce((x, y) => x + y, 0) - (v[0] + v[v.length - 1]) / 2) / (v.length - 1);
const S = [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }], base = { spec: { lo: 450, hi: 650, design: 532, sub: { n: 1.52 } }, layers: S };
const film = (make, spec) => normFilm({ ...base, spec: { ...base.spec, ...spec }, make }), rows = f => allLimits(f, filmSpec(f), f.make).filter(r => r.used), given = f => makeLimits(f, filmSpec(f), f.make), by = f => Object.fromEntries(rows(f).map(r => [r.key, r]));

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
  for (const r of Object.values(g)) assert.ok(r.auto && r.ok, r.label + ': the limit suggested is one that the design meets');
  // the other targets have R at λ₀ too, on the side they want it
  for (const [spec, want] of [[{ target: 'hr' }, 'ge'], [{ target: 'edge', edge: 600, passBelow: true }, 'le'], [{ target: 'edge', edge: 600, passBelow: false }, 'ge']]) assert.equal(by(film({ use: { lam: true } }, spec)).lam.op, want);
  const s = by(film({ use: { lamlo: true, lamhi: true }, splitTol: 4 }, { target: 'split', R: 30 })); assert.deepEqual([s.lamlo.op, s.lamlo.value, s.lamhi.op, s.lamhi.value], ['ge', 26, 'le', 34]);
});
test('only the limits given are asked of anyone; a suggestion is, once taken, at the value it had; one given no more is a suggestion again, its wavelengths gone (FB-123)', () => {
  const f = film({ limits: { max: 0.5 }, bands: { mean: [500, 600] } }), m = f.make, s = filmSpec(f), offers = () => suggestedLimits(f, s, m), lines = () => drawingNote(f, s, m).slice(1, -1);
  assert.deepEqual([given(f).map(r => r.key), offers().map(r => r.key), lines().length], [['max'], ['mean', 'tmean'], 1]);
  const [mean] = offers(); takeLimits(m, [mean]); assert.deepEqual([m.limits.mean, by(f).mean.where, given(f).map(r => r.key).join(), lines().length], [mean.value, '500–600 nm', 'mean,max', 2]);
  f.layers[0].d = 50; assert.equal(by(f).mean.value, mean.value, 'and is kept as the design changes'); f.layers[0].d = 90;
  setLimitBand(m, 'max', [500, 520]); dropLimit(m, 'max'); const r = by(f).max; assert.ok(r.auto && !r.own && offers().some(q => q.key === 'max'), 'its value and its wavelengths went with it');
  dropLimit(m, 'mean'); assert.deepEqual([given(f), lines()], [[], ['no limits ordered on ρ(λ) or τ(λ)']]); takeLimits(m, offers()); assert.deepEqual(given(f).map(r => r.key), ['mean', 'max', 'tmean']);
  // an old file: one left out is not suggested, one asked for is; a value typed is its own either way
  const old = film({ limits: { lam: 0.4 }, use: { mean: false, tmin: true, lam: true } }); assert.deepEqual([given(old).map(r => r.key), suggestedLimits(old, s, old.make).map(r => r.key)], [['lam'], ['max', 'tmean', 'tmin']]);
});
test('a splitter’s limits that are its reflectance wanted, give or take its tolerance, go with either; one of another value stays', () => {
  const f = film({ limits: { min: 27, max: 40 }, splitTol: 3 }, { target: 'split', R: 30 }); wantSplit(f, 50, 3); assert.deepEqual([f.spec.R, f.make.limits], [50, { min: 47, max: 40 }]); wantSplit(f, 50, 5); assert.deepEqual([f.make.splitTol, f.make.limits], [5, { min: 45, max: 40 }]);
});
test('with no limit given there is nothing for the yield to judge by', () => {
  const f = film({}), s = filmSpec(f), Y = filmYield(filmTolerance(f.layers, s, { sigma: 1, runs: 10 }).stacks, f, s, f.make); assert.deepEqual([Y.runs, Y.rows], [10, []]);
});
test('the yield counts each run over the limits’ own wavelengths, only those given', () => {
  const f = film({ limits: { max: 0.9, tmin: 99, lam: 0.4 }, bands: { max: [520, 620] }, }), s = filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 3, runs: 60 }), Y = filmYield(T.stacks, f, s, f.make);
  const pass = T.stacks.map(L => [most(over(L, 520, 620)) <= 0.9, 100 - most(over(L, 450, 650)) >= 99, R(L, 1.52, 532) <= 0.4]);
  assert.deepEqual(Y.rows.map(r => [r.key, r.pass]), ['max', 'tmin', 'lam'].map((k, i) => [k, pass.filter(p => p[i]).length])); assert.equal(Y.pass, pass.filter(p => p.every(Boolean)).length);
  assert.ok(Y.pass > 0 && Y.pass < 60 && new Set(Y.rows.map(r => r.pass)).size > 1, 'a test that tells them apart: ' + Y.rows.map(r => r.pass));
});
test('the note, the pages and the CSV give each limit given its own wavelengths, and no other limit', async () => {
  globalThis.document = undefined;
  const { filmCsv } = await import('../../src/io/files.js'), { filmDataSet } = await import('../../src/io/film-data.js');
  class Page { constructor() { this.t = []; this.l = []; } fillText(t) { this.t.push(t); } beginPath() { this.p = []; } moveTo(x) { this.p.push(x); } lineTo(x) { this.p.push(x); } setLineDash(d) { this.d = d; } stroke() { if (this.d && this.d.length) this.l.push(this.p); } fillRect() {} }
  const f = film({ limits: { max: 0.9, lam: 0.5, mean: 0.7 }, bands: { max: [500, 800] } }), note = drawingNote(f, filmSpec(f), f.make);
  assert.deepEqual(note.slice(1, -1), ['mean ρ(λ) ≤ 0.7 %, 450 nm ≤ λ ≤ 650 nm, AOI 0°, mean of s and p', 'ρ(λ) ≤ 0.9 %, 500 nm ≤ λ ≤ 800 nm, AOI 0°, mean of s and p', 'ρ(λ) ≤ 0.5 %, λ = 532 nm, AOI 0°, mean of s and p']);
  const pages = filmSpecRecs(Page, f, {}), t = pages[0].t; for (const w of ['500–800 nm', '532 nm', '≤ 0.9', '≤ 0.7', '≤ 0.5']) assert.ok(t.includes(w), w); assert.equal(t.filter(w => /^≤ |^≥ /.test(w)).length, 3); assert.ok(t.join(' ').includes('over 450–800 nm at 0°'));
  assert.ok(pages[1].l.flat().every(x => x > 40 && x < 300), 'the limit’s line stays inside its plot');
  const csv = filmCsv(f).split('\r\n'); assert.ok(csv.some(l => /^R max,500–800 nm,≤ 0\.9,[\d.]+,/.test(l)) && csv.some(l => /^R at λ₀,532 nm,≤ 0\.5,/.test(l)) && !csv.some(l => /^T mean/.test(l)), csv.slice(-5).join('|'));
  const tab = filmDataSet(f).items.find(i => i.name === 'limits').cols; assert.deepEqual(tab.map(c => c.values.length), [3, 3, 3, 3, 3, 3, 3]); assert.deepEqual(tab.find(c => c.name === 'value').values, [0.7, 0.9, 0.5]);
  // none given: what the design gives, and no limit
  const none = film({}), plain = filmCsv(none), items = filmDataSet(none).items; assert.match(plain, /no limits are given: what the design gives,wavelengths/); assert.ok(!/[≤≥]/.test(plain)); assert.ok(!items.some(i => i.name === 'limits')); assert.deepEqual(items.find(i => i.name === 'figures').cols.map(c => c.name), ['figure', 'from', 'to', 'design gives', 'at angle']);
});
/* ---------- a limit that cannot be judged (FB-130) ---------- */
class Page { constructor() { this.t = []; } fillText(t) { this.t.push(t); } moveTo() {} lineTo() {} setLineDash() {} fillRect() {} beginPath() {} stroke() {} }
const glass = (limits, bands, more) => normFilm({ name: 'X', spec: { lo: 450, hi: 650, design: 550, ...more }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }], make: { limits, bands } });
test('a limit over wavelengths where the substrate has no index is neither met nor missed, and says why; the yield is of the rest', () => {
  for (const [f, why] of [[glass({ max: 1, mean: 1, tmean: 95, tmin: 90 }, { max: [8500, 10000], mean: [8500, 10000], tmean: [8500, 10000], tmin: [8500, 10000] }), 'N-BK7 has no index at 8500–10000 nm'], [glass({ max: 99, tmin: 0 }, { max: [1000, 12000], tmin: [1000, 12000] }), 'N-BK7 has no index at some of 1000–12000 nm'],
    [glass({ max: 99 }, { max: [500, 1000] }, { sub: { glass: 'Germanium' }, lo: 3000, hi: 5000, design: 4000 }), 'Germanium is not transparent at 500–1000 nm'], [glass({ max: 99 }, {}, { lo: 500, hi: 1000, sub: { glass: 'Germanium' } }), 'Germanium is not transparent at 550 nm']])
    for (const r of given(f)) assert.deepEqual([r.ok, r.design, r.at, r.why], [false, NaN, null, why], r.label);
  for (const r of given(glass({ max: 1, mean: 1 }, { max: [900, 1200] }))) assert.ok(r.why === '' && isFinite(r.design), r.label);
  assert.equal(unjudgedWords(given(glass({ max: 1, mean: 1 }, { max: [8500, 10000] }))), 'R max cannot be judged: N-BK7 has no index at 8500–10000 nm'); assert.equal(unjudgedWords(given(glass({ max: 1 }, {}))), '');
  const f = glass({ max: 1, mean: 99 }, { max: [8500, 10000] }), s = filmSpec(f), T = filmTolerance(f.layers, s, { runs: 10 }), Y = filmYield(T.stacks, f, s, f.make), one = glass({ max: 1 }, { max: [8500, 10000] });
  assert.deepEqual([Y.pass, Y.rows.map(r => r.key + ' ' + r.pass + ' ' + !!r.why)], [10, ['mean 10 false', 'max 0 true']]); assert.equal(filmYield(T.stacks, one, s, one.make).pass, 0);
});
test('the specification marks such a limit, asks for no curve there, and the files say it too', async () => {
  const { filmDataSet } = await import('../../src/io/film-data.js'), { filmCsv } = await import('../../src/io/files.js'), f = glass({ max: 1, min: 0, mean: 99 }, { max: [8500, 10000] }), s = filmSpec(f), tol = filmTolerance(f.layers, s, { runs: 10 });
  const pages = filmSpecRecs(Page, f, { tol, yield: filmYield(tol.stacks, f, s, f.make) }), t = pages.map(p => p.t.join(' ')).join(' '), row = pages[0].t.slice(pages[0].t.indexOf('R max (%)'));
  assert.deepEqual(row.slice(0, 4), ['R max (%)', '8500–10000 nm', '≤ 1', '']); assert.equal(row.slice(4, 6).join(' '), 'cannot be judged'); assert.match(t, /R max cannot be judged: N-BK7 has no index at 8500–10000 nm\./); assert.match(t, /8500 nm ≤ λ ≤ 10000 nm.*?\(the design cannot be judged by it\)/);
  assert.match(t, /witness sample from the same run over 450–650 nm/); assert.match(t, /\(10 of 10\) meet every limit on page 1 that can be judged/); assert.ok(!/NaN/.test(t));
  const csv = filmCsv(f); assert.match(csv, /R max,8500–10000 nm,≤ 1,cannot be judged: N-BK7 has no index at 8500–10000 nm/); assert.ok(!/NaN/.test(csv) && !/^(8[5-9]|9)\d+,/m.test(csv));
  const L = filmDataSet(f).items.find(i => i.name === 'limits').cols; assert.deepEqual(L.find(c => c.name === 'cannot be judged').values, ['', 'N-BK7 has no index at 8500–10000 nm']);
});
test('means are explained where one is ordered, and nowhere else (FB-132)', () => {
  const says = (limits, more) => { const f = glass(limits, {}, { theta: 30, ...more }); return filmSpecRecs(Page, f, { tol: filmTolerance(f.layers, filmSpec(f), { runs: 10 }) }).map(p => p.t.join(' ')).join(' '); };
  assert.match(says({ max: 5, mean: 5 }), /at every angle, a mean being over the wavelengths at one angle\./); const t = says({ min: 1, max: 99 }, { target: 'split' }); assert.match(t, /over its wavelengths at every angle\./); assert.ok(!/a mean (being|at its)/.test(t));
});
