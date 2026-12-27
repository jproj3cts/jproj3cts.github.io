/* What the searches aim at (src/core/film-aim.js): with limits given, to meet them, then a lower merit; with none, the merit, as it always was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmSpec, normFilm } from '../../../shared/core/film.js';
import { filmMerit } from '../../../shared/core/film-band.js';
import { makeLimits } from '../../../shared/core/film-make.js';
import { toEnd } from '../../../shared/core/coatdesign.js';
import { aimCame, aimStays, aimWords, filmAim, FILM_SEARCH } from '../../src/core/film-aim.js';
import { FILM_THIN } from '../../src/core/film-opt.js';
import { filmJob } from '../../src/core/film-jobs.js';
import { ownR } from './fixed/own-stack.mjs';

const OLD = JSON.parse(readFileSync(new URL('./fixed/searches.json', import.meta.url), 'utf8')), KINDS = ['optimise', 'starts', 'needle', 'materials'], n12 = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toPrecision(12) : v)));
const rowsOf = (f, layers) => { const g = { ...f, layers }; return makeLimits(g, filmSpec(g), g.make); }, miss = rows => Math.max(0, ...rows.filter(r => !r.ok).map(r => Math.abs(r.design - r.value)));
const longpass = make => normFilm({ ...JSON.parse(readFileSync(new URL('../../../demos/longpass-600.jekfilm', import.meta.url), 'utf8')), make });

test('with no limit given every search comes to what it did before there was anything else to aim at (figures kept from then, FB-124)', () => {
  for (const { film, came } of OLD) for (const kind of KINDS) assert.deepEqual(n12(toEnd(filmJob(kind, normFilm(film)))), came[kind], kind + ' ' + JSON.stringify(film.spec));
  const f = normFilm(OLD[0].film); assert.equal(filmAim(f, filmSpec(f)), FILM_SEARCH);
});
test('with limits given no search ends worse than it began, by the figures of Make it: their largest miss, then the merit; and it tells that number', () => {
  const pair = (H, L, n, l) => Array.from({ length: n }, (_, i) => { const m = i % 2 ? L : H; return { n: m, d: l / 4 / m }; });
  const all = [[{ spec: { lo: 450, hi: 700, design: 550 }, layers: [{ n: 1.38, d: 100 }, { n: 2.3, d: 60 }, { n: 1.46, d: 90 }, { n: 2.3, d: 20 }], make: { limits: { max: 0.8, tmean: 99.7 } } }, true],
    // (limits away from the band altogether, which the merit knows nothing of)
    [{ spec: { lo: 530, hi: 534, design: 532 }, layers: pair(1.46, 2.1, 4, 700), make: { limits: { max: 0.1, lam: 0.05, mean: 0.2 }, bands: { mean: [1050, 1078] } } }, true],
    [{ spec: { target: 'split', R: 30, lo: 600, hi: 660, design: 633, angles: 'band', theta0: 40, theta: 50, pol: 'p' }, layers: pair(2.3, 1.46, 5, 633), make: { limits: { min: 27, max: 33, tmin: 66 } } }, true],
    [{ spec: { target: 'hr', lo: 500, hi: 600, design: 550, sub: { n: 1.5 } }, layers: [{ n: 1.46, d: 90 }, { n: 1, d: 60, metal: 'Ag' }], make: { limits: { min: 95, tmin: 0 } } }, false],
    [{ spec: { lo: 450, hi: 650 }, layers: [{ n: 1.38, d: 99 }], make: { limits: { max: 0.001 } } }, false]];
  for (const [d, can] of all) for (const kind of KINDS) {
    const f = normFilm(d), s = filmSpec(f), o = toEnd(filmJob(kind, f)), was = rowsOf(f, f.layers), now = rowsOf(f, o.layers), of = (rows, L) => (miss(rows) ? 1 + miss(rows) : filmMerit(L, s)), said = kind + ' ' + JSON.stringify(d.make) + ': ' + o.before + ' to ' + o.after;
    assert.ok(o.after <= o.before, said); assert.ok(Math.abs(o.before - of(was, f.layers)) < 1e-9 && Math.abs(o.after - of(now, o.layers)) < 1e-9, said + ', by Make it ' + of(now, o.layers));
    if (can && kind !== 'optimise') assert.ok(now.every(r => r.ok), said + ', all to be met');
    // from where all are met, none is missed, and the merit is no higher
    if (o.after <= 1) { const again = toEnd(filmJob('optimise', { ...f, layers: o.layers })); assert.ok(again.after <= o.after && rowsOf(f, again.layers).every(r => r.ok), said); }
  }
});
test('the long-pass that has to reflect 97% over 460–570 nm and pass 95% over 630–750: each search comes nearer, by a calculation of the test’s own, and Choose materials meets both', () => {
  const f = longpass({ limits: { refl: 97, tpass: 95 }, bands: { refl: [460, 570], tpass: [630, 750] } }), s = filmSpec(f), far = L => { const over = (a, b) => Array.from({ length: 601 }, (_, i) => a + (b - a) * i / 600).map(nm => 100 * ownR(L, s.n0, s.nsAt(nm), 0, nm, 's')); return Math.max(97 - Math.min(...over(460, 570)), Math.max(...over(630, 750)) - 5, 0); }, start = far(f.layers);
  assert.ok(start > 7); for (const [kind, most] of [['optimise', 4.5], ['needle', 1]]) { const o = toEnd(filmJob(kind, f)), d = far(o.layers); assert.ok(d < most && Math.abs(d - (o.after - 1)) < 0.01, kind + ': ' + d + ', told ' + (o.after - 1)); }
  const o = toEnd(filmJob('materials', f)); assert.ok(o.after < 1 && far(o.layers) < 1e-3, 'materials: ' + far(o.layers));
});
test('the slope a search goes by has no step in it where a limit is met: a thickness moved a little moves it a little', () => {
  const f = normFilm({ spec: { lo: 450, hi: 650 }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }], make: { limits: { max: 1, tmean: 99.5, lam: 0.4 }, bands: { max: [480, 700] } } }), s = filmSpec(f), a = filmAim(f, s), at = d => a.merit([{ n: 1.38, d }, ...f.layers.slice(1)], s, 25, 1);
  let met = 0, not = 0, last = at(60); for (let d = 60.02; d < 130; d += 0.02) { const v = at(d); assert.ok(Math.abs(v - last) < 2e-3, d + ': ' + last + ' to ' + v); last = v; if (v < 0.01) met++; else not++; } assert.ok(met > 100 && not > 100, met + ' ' + not);
});
test('in words', () => {
  assert.equal(aimWords(1.0702), 'largest miss of a limit 0.071%'); assert.equal(aimWords(0.00442), 'merit 4.42×10⁻³');
  const r = n => Array.from({ length: 3 }, (_, i) => ({ ok: i < n }));
  assert.equal(aimCame({ before: 0.02, after: 0.01 }, []), 'Merit 0.020 to 0.010'); assert.equal(aimCame({ before: 0.02, after: 0.01 }, r(3)), 'Merit 0.020 to 0.010, with all 3 limits met');
  assert.equal(aimCame({ before: 3.5, after: 1.25 }, r(1)), 'Largest miss of a limit 2.500% to 0.250%, with 1 of 3 met'); assert.equal(aimCame({ before: 3.5, after: 0.01 }, r(3)), 'Largest miss of a limit 2.500% to none, with all 3 limits met: merit 0.010');
});
test('a limit that cannot be judged is left out of a search and never said to be met; with none that can be, it goes by the merit (FB-130)', () => {
  const at = (limits, bands) => normFilm({ spec: { lo: 450, hi: 650 }, layers: [{ n: 1.38, d: 90 }, { n: 2.1, d: 125 }, { n: 1.63, d: 80 }], make: { limits, bands } }), IR = [8500, 10000], none = at({ max: 1, tmean: 99 }, { max: IR, tmean: IR }), one = at({ max: 1, mean: 0.3 }, { max: IR }), bare = at({}, {}), only = at({ mean: 0.3 }, {});
  assert.equal(filmAim(none, filmSpec(none)), FILM_SEARCH);
  for (const kind of KINDS) {
    const o = toEnd(filmJob(kind, none)); assert.deepEqual(o, toEnd(filmJob(kind, bare)), kind); assert.match(aimCame(o, rowsOf(none, o.layers)), /^Merit \S+ to \S+$/);
    const p = toEnd(filmJob(kind, one)); assert.deepEqual(p, toEnd(filmJob(kind, only)), kind); assert.match(aimCame(p, rowsOf(one, p.layers)), /with (the limit met|0 of 1 met)/);
  }
});
/* ---------- a limit met at the start is met at the end (FB-131) ---------- */
const nir = o => ({ spec: { lo: 957.6, hi: 1170.4, design: 1064, edge: 1064, passBelow: false, pol: 'p', R: 40, ...o.spec }, layers: o.d.map((d, i) => ({ mat: i % 2 ? 'SiO2' : 'Ta2O5', n: i % 2 ? 1.4626 : 2.0598, d })), make: { limits: o.limits, bands: o.bands } });
test('no search breaks a limit that was met, nor ends further from those that were not', () => {
  // (each broke one when it went by the largest miss alone: R max on the passed side, T min, R max on the passed side over its own wavelengths)
  const all = [nir({ spec: { target: 'edge' }, d: [148.87, 69.35, 86.2], limits: { refl: 29.19, pass: 18.72 } }), nir({ spec: { target: 'split', theta: 30 }, d: [78.75, 100.52, 120.86, 123.75, 167.87, 62.15, 46.15], limits: { min: 1.38, max: 37.08, tmin: 70.37, lamlo: 10.59, lamhi: 0 } }),
    longpass({ limits: { refl: 90, pass: 8 }, bands: { pass: [620, 680] } })];
  let nearer = 0;
  for (const d of all) for (const kind of KINDS) {
    const f = normFilm(d), was = rowsOf(f, f.layers), o = toEnd(filmJob(kind, f)), now = rowsOf(f, o.layers), said = kind + ' ' + JSON.stringify(d.make.limits) + ': ' + now.map(r => r.key + ' ' + r.design);
    assert.ok(was.some(r => r.ok) && was.some(r => !r.ok)); was.forEach((r, i) => assert.ok(!r.ok || now[i].ok, said + ', broken: ' + r.key)); assert.ok(miss(now) <= miss(was) && Math.abs(o.after - 1 - miss(now)) < 1e-9 || !miss(now), said); if (miss(now) < miss(was) - 0.5) nearer++;
  }
  assert.ok(nearer >= 11, 'and most come nearer: ' + nearer);
});
test('where nothing can be done without breaking one the coating stays, and it is said', () => {
  // (one wavelength, R as it is asked to be at least and half that at most)
  const d = { spec: { target: 'split', lo: 550, hi: 550, design: 550 }, layers: [{ n: 2.1, d: 40 }, { n: 1.46, d: 60 }] }, R = rowsOf(normFilm({ ...d, make: { limits: { min: 1 } } }), d.layers)[0].design, f = normFilm({ ...d, make: { limits: { min: R, max: R / 2 } } });
  for (const kind of KINDS) { const o = toEnd(filmJob(kind, f)); assert.deepEqual(o.layers.map(L => [L.n, L.d]), f.layers.map(L => [L.n, L.d]), kind); assert.equal(aimStays(o, rowsOf(f, o.layers)), 'Nothing found comes nearer without breaking R min, which is met: the coating stays as it was'); }
  assert.equal(aimStays({ before: 3, after: 2 }, [{ ok: true, label: 'R min' }]), ''); assert.equal(aimStays({ before: 0.5, after: 0.5 }, [{ ok: true, label: 'R min' }]), ''); assert.equal(aimStays({ before: 3, after: 3 }, [{ ok: false, label: 'R min' }]), '');
});
test('Add layers leaves none too thin to make (FB-132)', () => {
  const f = longpass({ limits: { refl: 95, pass: 10, tpass: 90 } }), o = toEnd(filmJob('needle', f)); assert.ok(o.layers.every(L => L.d >= FILM_THIN), o.layers.map(L => L.d).join(' ')); assert.ok(o.after < 9 && o.added === o.layers.length - f.layers.length, o.after + ' ' + o.added);
});
