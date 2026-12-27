/* The coating specification's pages (shared/io/film-pages.js), recorded with what is written and drawn where: any number
   of layers on as many pages as they need, nothing over the footer, and the reflectance plot with the limits on R alone. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filmCurves, filmSpec, normFilm } from '../../../shared/core/film.js';
import { filmYield, limText, makeLimits, suggestedLimits, suggestWords, takeLimits } from '../../../shared/core/film-make.js';
import { filmTolerance } from '../../../shared/core/film-tol.js';
import { filmSpecRecs } from '../../../shared/io/film-pages.js';

class Page {
  constructor(w, h) { this.w = w; this.h = h; this.text = []; this.lines = []; this.dash = []; }
  fillText(t, x, y) { this.text.push({ t, x, y, size: +/([\d.]+)px/.exec(this.font)[1], mono: /Courier/.test(this.font), align: this.textAlign }); }
  beginPath() { this.path = []; } moveTo(x, y) { this.path.push([x, y]); } lineTo(x, y) { this.path.push([x, y]); }
  setLineDash(d) { this.dash = d; } stroke() { this.lines.push({ pts: this.path, dash: this.dash.length > 0, ink: this.strokeStyle }); } fillRect() {}
}
// (own: with every limit suggested for it taken as its own, so that they are ordered)
const own = f => { takeLimits(f.make, suggestedLimits(f, filmSpec(f), f.make)); return f; }, asKept = slug => normFilm(JSON.parse(readFileSync(new URL('../../../demos/' + slug + '.jekfilm', import.meta.url), 'utf8'))), ordered = own, load = slug => own(asKept(slug));
const stack = (n, spec) => own(normFilm({ name: 'Mirror of ' + n, spec: { target: 'hr', sub: { glass: 'N-BK7' }, lo: 500, hi: 600, design: 550, theta: 30, ...spec }, tol: { runs: 10 }, layers: Array.from({ length: n }, (_, i) => ({ n: i % 2 ? 1.46 : 2.1, d: 50 + i / 10 })) }));
function pagesOf(f, tol) {
  const s = filmSpec(f), T = tol ? filmTolerance(f.layers, s, f.tol) : null;
  return filmSpecRecs(Page, f, { date: '2026-12-27', tol: T, yield: T ? filmYield(T.stacks, f, s, f.make) : null });
}
test('any number of layers, with and without a tolerance run: every layer once and in order, nothing over the footer or off the paper', () => {
  for (const n of [0, 1, 2, 12, 15, 16, 17, 18, 19, 20, 21, 24, 28, 31, 40, 41, 42, 43, 44, 45, 46, 85, 86, 87, 88, 128, 200]) for (const tol of n ? [false, true] : [false]) {
    const pages = pagesOf(stack(n), tol), said = n + ' layers' + (tol ? ' and a run' : '');
    const foot = p => p.text.filter(q => /^Page \d+ of \d+$/.test(q.t));
    pages.forEach((p, i) => {
      assert.deepEqual(foot(p).map(q => q.t), ['Page ' + (i + 1) + ' of ' + pages.length], said);
      assert.ok(p.text.some(q => q.t === 'Mirror of ' + n) && p.text.some(q => q.t === '2026-12-27'), said + ': its name and date');
      const top = foot(p)[0].y - 7, body = p.text.filter(q => q.y < 840 && !/^Page \d|^Designed in/.test(q.t));
      for (const q of body) assert.ok(q.y + 0.25 * q.size < top && q.x >= 40 && q.x <= 560, said + ', page ' + (i + 1) + ': “' + q.t + '” at ' + q.x + ', ' + q.y);
      for (const l of p.lines) for (const [x, y] of l.pts) assert.ok(y < top && y > 0 && x > 40 && x < 560, said + ', page ' + (i + 1) + ': a line to ' + x + ', ' + y);
      // no line of writing on another (the two plots stand side by side)
      const at = body.filter(q => q.align === 'left' && q.x < 60).map(q => q.y).sort((a, b) => a - b);
      at.forEach((y, k) => assert.ok(!k || y - at[k - 1] < 0.01 || y - at[k - 1] >= 7, said + ', page ' + (i + 1) + ': lines ' + at[k - 1] + ' and ' + y));
      assert.ok(body.length > 4, said + ': no empty page');
    });
    const design = pages.slice(1).flatMap((p, i) => p.text.map(q => ({ ...q, page: i }))), nums = design.filter(q => q.align === 'right' && Math.abs(q.x - 84) < 0.01 && /^\d+$/.test(q.t)).map(q => +q.t);
    assert.deepEqual(nums, Array.from({ length: n }, (_, i) => i + 1), said + ': every layer');
    const total = design.find(q => q.t === 'Total'); if (n) assert.ok(design.some(q => q.page === total.page && q.t === String(n)), said + ': the total with the last layer');
    for (const t of ['Reflectance against wavelength', ...(tol ? ['Tolerance', '9 runs in 10'] : [])]) assert.equal(design.filter(q => q.t === t).length, 1, said + ': ' + t);
    if (tol) assert.ok(design.some(q => /^Yield: /.test(q.t)), said + ': its yield');
  }
  assert.equal(pagesOf(stack(6), true).length, 2, 'a short stack is two pages, as it was');
});
test('the reflectance plot draws the limits on R and no other: the V-coat’s curve is not flat under its limit on T', () => {
  for (const slug of ['vcoat-1064', 'bbar-visible', 'hr-1064', 'splitter-45', 'longpass-600']) {
    const f = load(slug), pages = pagesOf(f, false), p = pages.find(q => q.text.some(x => x.t === 'Reflectance against wavelength'));
    const under = (p.text.find(x => x.t === 'Transmittance against wavelength') || { y: Infinity }).y, R = p.lines.filter(l => l.pts[0][1] < under && l.dash && l.pts.length === 2 && l.pts[0][1] === l.pts[1][1] && l.pts[1][0] - l.pts[0][0] > 40);
    // (the limit on the mean is no line the curve must keep to: an AR's R max alone, a mirror's R min; the curve of a design that meets them is on their right side)
    const lims = makeLimits(f, filmSpec(f), f.make).filter(r => r.q === 'R' && r.key !== 'mean'), key = f.spec.target === 'ar' ? 'R max limit' : f.spec.target === 'hr' ? 'R min limit' : 'limits';
    assert.equal(R.length, { ar: 1, hr: 1 }[f.spec.target] || 2, slug + ': its limits on R max and R min'); assert.equal(R.length, lims.length); assert.ok(p.text.some(q => q.t === key), slug + ': ' + key);
    // (a curve is 121 points and its largest and smallest)
    if (R.length === 1) for (const c of p.lines.filter(l => !l.dash && l.pts.length >= 121).slice(0, f.spec.theta > 0 ? 2 : 1)) assert.ok(c.pts.every(q => (f.spec.target === 'ar' ? q[1] >= R[0].pts[0][1] - 1e-6 : q[1] <= R[0].pts[0][1] + 1e-6)), slug + ': the curve keeps to its limit');
    // an anti-reflection coating's curve fills some of the plot's height
    if (f.spec.target !== 'ar') continue;
    const c = p.lines.find(l => !l.dash && l.pts.length >= 121), ys = c.pts.map(q => q[1]);
    assert.ok(Math.max(...ys) - Math.min(...ys) > 20, slug + ': the curve runs over ' + (Math.max(...ys) - Math.min(...ys)).toFixed(1) + ' points of the plot');
  }
});
test('the medium the light comes from is named in the order, the drawing note and the witness’s instruction: air, or not air', () => {
  for (const [n0, medium, note, sample] of [[1, 'Air (n = 1)', /, light from air:$/, / at 0°, in air, and send the measured curve/], [1.33, 'A medium of n = 1.33, not air', /, light from n = 1\.33, not air:$/, /in the incident medium \(n = 1\.33\), not in air, .*, for light from that medium, are on page 2/]]) {
    const f = normFilm({ spec: { n0 }, layers: [{ n: 1.38, d: 99 }] }), p = pagesOf(f, false)[0], t = p.text.map(q => q.t);
    assert.equal(t[t.indexOf('Incident medium') + 1], medium);
    const at = t.indexOf('Verification'), lines = t.slice(at + 1, t.indexOf('Drawing note'));
    assert.match(lines.join(' '), sample); assert.match(t[t.indexOf('Drawing note') + 1], note);
    for (const q of p.text.filter(x => /^Coating \(λ/.test(x.t))) assert.ok(48 + q.t.length * 0.6 * q.size < 547, 'the note’s first line fits');
  }
});
test('an edge’s limits are drawn on their own side of it, and named over no more than the band', () => {
  // [the band, the edge, which side passes]: the reflected side's limit and the passed side's, from and to, in nm
  for (const [spec, refl, pass] of [[{ passBelow: false }, [450, 588], [612, 750]], [{ passBelow: true }, [612, 750], [450, 588]], [{ passBelow: false, edge: 800 }, [450, 750], null], [{ passBelow: true, edge: 420 }, [450, 750], null]]) {
    const was = load('longpass-600'), f = normFilm({ ...was, spec: { ...was.spec, ...spec } }), p = pagesOf(f, false)[1], g = p.lines.find(l => !l.dash && l.pts.length >= 121).pts;
    const nm = x => 450 + 300 * (x - g[0][0]) / (g.at(-1)[0] - g[0][0]), got = p.lines.filter(l => l.dash && l.pts.length === 2 && l.pts[1][0] - l.pts[0][0] > 40).map(l => l.pts.map(q => Math.round(nm(q[0]))));
    assert.deepEqual(got, [refl, pass].filter(Boolean), JSON.stringify(spec));
    const where = pagesOf(f, false)[0].text.map(q => q.t), at = where.findIndex(t => /reflected side/.test(t)); assert.equal(where[at + 1], refl.join('–') + ' nm');
  }
});
test('page 1 names the pages the layers and the curves are on, however many the layers fill', () => {
  const met = new Set();
  for (const n of [0, 1, 6, 26, 27, 28, 29, 30, 31, 40, 60, 90, 120, 200]) for (const tol of n ? [false, true] : [false]) for (const n0 of [1, 1.33]) {
    const pages = pagesOf(stack(n, { n0 }), tol), first = pages[0].text.map(q => q.t).join(' '), on = t => 1 + pages.findIndex(p => p.text.some(q => q.t === t)), curves = on('Reflectance against wavelength');
    assert.equal(+/\(design on page (\d+)\)/.exec(first)[1], on('Layers, from the incident medium to the substrate'), n + ' layers');
    assert.equal(+/are on page (\d+)\./.exec(first)[1], curves, n + ' layers: the curves'); met.add(curves);
  }
  assert.ok(met.has(2) && met.has(3) && met.size >= 4, [...met].join());
});
// how wide a line is in the PDF: the standard fonts' own widths, Greek letters and ≤ from Symbol
const HELV = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const OTHER = { '–': 556, '—': 1000, '…': 1000, '°': 400, '±': 584, '’': 222, '“': 333, '”': 333, 'μ': 556, 'λ': 549, 'ρ': 549, 'τ': 439, 'σ': 603, '≤': 549, '≥': 549, 'é': 556 };
function wide(q) {
  const t = q.t;
  return q.size * (q.mono ? 0.6 * t.length : [...t].reduce((w, c) => { const k = HELV[c.charCodeAt(0) - 32] || OTHER[c]; assert.ok(k, 'a letter with no width here: ' + c); return w + k; }, 0) / 1000);
}
test('a name of 119 letters, a band and an angle of six decimals and long limits stay on the paper, each in its own column', () => {
  const words = 'Broadband anti-reflection coating for the first surface of the camera window, revision seven, as agreed with the maker'.padEnd(119, 'x'), band = { lo: 1450.123456, hi: 1650.654321, design: 1550.123456, angles: 'band', theta0: 40.123456, theta: 50.123456, n0: 1.333333 };
  const limits = { mean: 5.6000000000000005, max: 0.123456789012345, tmean: 12.3456789012345, min: 0.00123456789012345, refl: 12.3456789012345, pass: 0.00123456789012345, tpass: 1.23456789012e-5, tmin: 0.00123456789012345 };
  for (const name of [words, 'W'.repeat(119), 'M_'.repeat(59), 'W '.repeat(60)]) for (const target of ['ar', 'hr', 'split', 'edge']) for (const n of [3, 40]) {
    const f = normFilm({ ...stack(n, { ...band, target, edge: 1550.123456, sub: { glass: 'Fused silica' } }), name, make: { limits } }), pages = pagesOf(f, true), said = target + ', ' + n + ' layers, ' + name.slice(0, 9);
    for (const [k, p] of pages.entries()) {
      const at = p.text.map(q => { const w = wide(q), x0 = q.align === 'right' ? q.x - w : q.align === 'center' ? q.x - w / 2 : q.x; return { ...q, x0, x1: x0 + w }; });
      for (const q of at) assert.ok(q.x0 >= 40 && q.x1 <= 550, said + ', page ' + (k + 1) + ': “' + q.t + '” from ' + q.x0.toFixed(0) + ' to ' + q.x1.toFixed(0));
      for (const a of at) for (const b of at) if (a !== b && Math.abs(a.y - b.y) < 4 && a.x0 <= b.x0) assert.ok(a.x1 <= b.x0 + 0.5, said + ', page ' + (k + 1) + ': “' + a.t + '” runs into “' + b.t + '”');
    }
    if (name === words) assert.ok(pages.every(p => p.text.filter(q => q.y > 60 && q.y < 84).map(q => q.t).join(' ') === name), said + ': the whole name');
    const first = pages[0].text.map(q => q.t); assert.ok(first.some(t => /1450\.123456/.test(t)) && !first.some(t => /5\.60000|000000/.test(t)), said);
    if (target === 'ar') assert.ok(first.includes('≤ 5.6'), 'a limit kept with rounding noise prints clean');
  }
});
test('a yield under 1% is written plainly on the page and in the file', () => {
  const f = normFilm({ ...load('hr-1064'), tol: { runs: 2000 } }), T = filmTolerance(f.layers, filmSpec(f), { runs: 10 }), t = filmSpecRecs(Page, f, { tol: T, yield: { runs: 2000, pass: 7, rows: [{}] } }).flatMap(p => p.text.map(q => q.t));
  assert.ok(t.some(x => /^Yield: 0\.35% of the runs \(7 of 2000\)/.test(x)), t.filter(x => /Yield/.test(x)).join()); assert.match(readFileSync(new URL('../../src/ui/designer.js', import.meta.url), 'utf8'), /runsShare\(Y\.pass, Y\.runs\) \+ ' %'/);
});
test('page 1 stands alone: the materials, the polarisation to measure in, how T is checked, no witness said, and s and p of a splitter judged on their mean (FB-22, 63, 64, 88)', () => {
  const page = (o, make = {}, layers = [{ n: 1.46, d: 90 }, { n: 2.1, d: 60 }, { n: 1.46, d: 80 }]) => pagesOf(own(normFilm({ name: 'X', spec: o, layers, make })), false)[0].text.map(q => q.t), all = (o, m, l) => page(o, m, l).join(' ').replace(/\s+/g, ' '), check = t => t.slice(t.indexOf('Verification'), t.indexOf('Drawing note'));
  const t = page({}); assert.equal(t[t.indexOf('Materials') + 1], 'SiO2, Ta2O5'); assert.ok(t.some(x => /^≤ [\d.]+$/.test(x)) && t.some(x => /^≥ [\d.]+$/.test(x)) && !t.some(x => /[<>]=/.test(x)));
  // the polarisation: s, p, both for their mean, and nothing square on, where there is one
  for (const [o, words] of [[{ target: 'hr', theta: 45, pol: 's' }, /the reflectance of a witness .* at 0° and 45°, in s-polarised light, in air, and send the measured curve with/], [{ target: 'hr', theta: 45, pol: 'p' }, /, in p-polarised light, in air,/], [{ theta: 45 }, /the reflectance and the transmittance of a witness .*, in s and in p, their mean to be compared with the limits, in air, and send the measured curves with/],
    [{ theta: 45, pol: 's', n0: 1.33 }, /, in s-polarised light, with its coated face in the incident medium/], [{}, / at 0°, in air, and send/]]) assert.match(check(all(o)), words, JSON.stringify(o));
  assert.ok(!/polarised/.test(check(all({}))));
  for (const [o, m, has] of [[{}, {}, true], [{}, { witness: false }, true], [{ target: 'hr' }, {}, false]]) assert.equal(/T is into the substrate\. .*take both out before comparing it with the limits on T\./.test(check(all(o, m))), has, JSON.stringify([o, m]));
  assert.match(check(all({}, { witness: false })), /No witness sample is asked for\. The maker’s standard checks of the run apply\./);
  // s and p, against Fresnel for a bare glass of 1.5 at 45°: 9.2% and 0.85%
  const split = { target: 'split', pol: 'avg', angles: 'band', theta0: 45, theta: 45, sub: { n: 1.5 }, design: 532 }, both = /The limits are on the mean of s and p, which differ at an angle: the design reflects 9\.2% of s and 0\.8% of p at 45°, at 532 nm\./;
  assert.match(all(split, {}, []), both); assert.ok(!both.test(all({ ...split, pol: 's' }, {}, []))); assert.ok(!/which differ/.test(all({ target: 'split' })));
});
test('the drawing note names ISO 9211 only with that durability, the abrasion’s class, and that T is into the substrate', async () => {
  const { drawingNote, MAKE_DURABILITY } = await import('../../../shared/core/film-make.js'), note = (durability, spec = {}) => { const f = own(normFilm({ spec, layers: [{ n: 1.38, d: 99 }], make: { durability } })); return drawingNote(f, filmSpec(f), f.make); };
  for (const k of Object.keys(MAKE_DURABILITY)) { const n = note(k); assert.equal(/ISO 9211/.test(n[0]), k === 'iso-9211', k); assert.equal(n.filter(l => /ISO 9211/.test(l)).length, k === 'iso-9211' ? 2 : 0, k); }
  assert.equal(note('mil-675').at(-1), 'Durability: MIL-C-675C (severe abrasion, adhesion, humidity, salt)');
  const n = note('maker'); assert.ok(n.filter(l => /τ/.test(l)).length === 1 && n.every(l => /τ/.test(l) === /, into the substrate$/.test(l)));
  assert.ok(note('maker', { target: 'split', theta: 45 }).some(l => /^Design reflects [\d.]+% of s and [\d.]+% of p at 45°, at 550 nm$/.test(l)));
});

test('a band of one wavelength is drawn: its point, and its limits across the plot (FB-107)', () => {
  for (const [spec, n] of [[{ target: 'ar' }, 1], [{ target: 'ar', theta: 45 }, 2], [{ target: 'split', theta: 45, theta0: 45, angles: 'band' }, 1]]) {
    const f = own(normFilm({ spec: { ...spec, lo: 633, hi: 633, design: 633 }, layers: [{ n: 1.38, d: 114.7 }] })), under = q => (q.text.find(x => x.t === 'Transmittance against wavelength') || { y: Infinity }).y, p = pagesOf(f, false).find(q => q.text.some(x => x.t === 'Reflectance against wavelength'));
    const plot = p.lines.filter(l => l.pts.every(([x, y]) => x < 290 && y < under(p)) && l.pts.length === 2), point = plot.filter(l => l.pts[1][0] - l.pts[0][0] === 10), lims = plot.filter(l => l.dash && l.pts[1][0] - l.pts[0][0] > 100);
    assert.equal(point.length, n, JSON.stringify(spec)); assert.equal(lims.length, spec.target === 'ar' ? 1 : 2); for (const l of [...point, ...lims]) assert.ok(l.pts.flat().every(Number.isFinite));
  }
});
test('one figure, written the same in Design, Make it, the tolerance run, the specification and the curves (FB-107)', () => {
  // (an AR’s R max of 1.5953… was 1.595 in one place and 1.596 in another; the page’s own words are held to these in the browser)
  for (const f of [normFilm({ spec: { lo: 450, hi: 650, design: 550 }, layers: [{ n: 1.38, d: 99.638 }] }), load('hr-1064')]) {
    const s = filmSpec(f), T = filmTolerance(f.layers, s, { sigma: 0, runs: 10 }), pages = pagesOf({ ...f, tol: { ...f.tol, sigma: 0 } }, true), t = pages.flatMap(p => p.text.map(q => q.t));
    for (const r of makeLimits(f, s, f.make).filter(q => q.q === 'R')) { const said = limText(r.design, r.op, r.value), at = t.map((x, i) => (x === r.label + ' (%)' ? i : -1)).filter(i => i >= 0); assert.equal(at.length, 2); assert.equal(t[at[0] + 3], said); assert.deepEqual(t.slice(at[1] + 1, at[1] + 4), [said, said, said]); }
    assert.equal(T.rows.length, 3);
  }
});
test('the curve goes as far as every limit does, beyond the band too, and what a splitter’s suggested limits are is said (FB-114, FB-115)', () => {
  const f = normFilm({ spec: { target: 'split', R: 30, lo: 500, hi: 600, design: 550, theta: 20 }, make: { bands: { max: [700, 720], min: [450, 460] }, limits: { max: 32 } }, layers: [{ n: 2.1, d: 65 }, { n: 1.46, d: 90 }] }), offered = suggestWords(suggestedLimits(f, filmSpec(f), f.make), filmSpec(f), f.make); own(f); const pages = pagesOf(f, true), t = pages.flatMap(p => p.text.map(q => q.t)).join(' ');
  assert.match(t, /over 450–720 nm at 0° and 20°/);
  const p = pages.find(q => q.text.some(x => x.t === 'Reflectance against wavelength')), left = p.lines.filter(l => l.pts.length > 100 && l.pts.every(([x]) => x < 300)), xs = l => l.pts.map(q => q[0]);
  assert.equal(left.length, 4, 'R and T, as a limit on T is ordered'); for (const l of left) assert.ok(Math.min(...xs(l)) === 82 && Math.abs(Math.max(...xs(l)) - 280) < 1e-6, 'from one end of the plot to the other');
  for (const w of ['450', '700']) assert.ok(p.text.some(x => x.t === w && x.x < 300), w);
  assert.equal(offered, 'R min is the reflectance wanted, 30% ± 3%; T min is what the limit on R max leaves');
  // the figure each limit is judged by is on the curve
  const C = filmCurves(f, 'R'), r = makeLimits(f, filmSpec(f), f.make).find(q => q.key === 'max'), on = [...C.R0, ...C.Rt].filter((v, i) => { const nm = C.nms[i % C.nms.length]; return nm >= 700 && nm <= 720; });
  assert.ok(on.length > 20 && 100 * Math.max(...on) <= r.design + 1e-9 && C.want.every((v, i) => Number.isNaN(v) === (C.nms[i] < 500 || C.nms[i] > 600)) && C.nms.every((nm, i) => !i || nm > C.nms[i - 1]));
});
test('a metal’s index has its source, one’s own film its table, and no colour is two things (FB-119)', () => {
  const own = n => ({ name: 'Run 7', nm: Array.from({ length: n }, (_, i) => 400 + 5 * i), n: Array.from({ length: n }, (_, i) => 2.2 - i / 1000), k: null }), of = (n, spec) => pagesOf(ordered(normFilm({ spec: { target: 'hr', lo: 500, hi: 600, design: 550, theta: 45, ...spec }, layers: [{ n: 1, d: 20, metal: 'Ag' }, { n: 1, d: 80, mat: own(n) }, { n: 1.46, d: 90 }] })), true), words = P => P.flatMap(p => p.text.map(q => q.t)).join(' ');
  const t = words(of(25)); assert.match(t, /Silver: P\. B\. Johnson and R\. W\. Christy, Phys\. Rev\. B 6, 4370 \(1972\)/); assert.match(t, /Run 7: its index is the designer’s own, given at 25 wavelengths, 400–520 nm/); assert.ok(!/table of your own/.test(t));
  for (let i = 0; i < 25; i++) assert.ok(t.includes(String(+(2.2 - i / 1000).toPrecision(6))), 'line ' + (i + 1));
  const long = words(of(120)); assert.match(long, /given at 120 wavelengths.*coating’s own file \(\.coat\)/); assert.ok(!long.includes('2.137'));
  assert.match(t, /judged at 0–45° as the limits on page 1 are/);
  for (const pol of ['avg', 's', 'p']) {
    const p = of(5, { pol }).find(q => q.text.some(x => x.t === 'Reflectance against wavelength')), long2 = p.lines.filter(l => l.pts.length > 50), at = l => (l.pts[0][0] < 300 ? 'band' : 'angle'), ink = k => long2.filter(l => at(l) === k).map(l => l.ink);
    const [s, pp] = ink('angle'), black = '#1a1a1a'; assert.deepEqual(ink('band'), [black, { avg: black, s, p: pp }[pol]], pol); assert.equal(new Set([s, pp, black]).size, 3); assert.deepEqual(long2.filter(l => at(l) === 'band').map(l => l.dash), [false, true]);
  }
});
test('a limit given on T has the design’s T beside it on the pages, with the limit drawn over its own wavelengths; without one there is none (FB-125)', () => {
  const f = asKept('longpass-600'), has = (g, t) => pagesOf(g, false).flatMap(p => p.text).filter(q => q.t === t).length;
  const g = normFilm({ ...f, make: { limits: { refl: 97, tpass: 95 }, bands: { refl: [460, 570], tpass: [630, 750] }, use: { pass: false } } }), pages = pagesOf(g, false), p = pages.find(q => q.text.some(x => x.t === 'Transmittance against wavelength'));
  assert.equal(has(f, 'Transmittance against wavelength'), 0); assert.ok(p && has(g, 'Transmittance against wavelength') === 1 && has(g, 'Reflectance against wavelength') === 1); assert.ok(p.text.some(q => q.t === 'T min, passed side limit'), 'its key');
  assert.match(pages[0].text.map(q => q.t).join(' '), new RegExp('are on page ' + (1 + pages.findIndex(q => q.text.some(x => x.t === 'Reflectance against wavelength'))) + ', those of T on page ' + (1 + pages.indexOf(p)) + '\\.'), 'and page 1 names their pages');
  const at = p.text.find(q => q.t === 'Transmittance against wavelength').y, flat = p.lines.filter(l => l.dash && l.pts.length === 2 && l.pts[0][1] === l.pts[1][1] && l.pts[0][1] > at && l.pts[1][0] - l.pts[0][0] > 30 && l.pts[1][0] < 300); assert.equal(flat.length, 1, 'its limit');
  // (its curve is under the limit somewhere over 630–750 nm: 93.5 against 95)
  const c = p.lines.find(l => !l.dash && l.pts.length >= 121 && l.pts[0][1] > at), [a, b] = flat[0].pts; assert.ok(c.pts.some(q => q[0] >= a[0] && q[0] <= b[0] && q[1] > a[1] + 0.5) && c.pts.some(q => q[0] >= a[0] && q[0] <= b[0] && q[1] < a[1]));
});
test('with no limit given the pages order none: what the design gives, for information, no limit, no verdict and no yield; and the note says so (FB-123)', () => {
  for (const spec of [{}, { theta: 30 }, { target: 'hr' }, { target: 'split', theta: 45 }, { target: 'edge', edge: 600, hi: 750 }]) {
    const f = normFilm({ spec, layers: [{ n: 1.38, d: 99 }, { n: 2.1, d: 60 }], tol: { runs: 10 } }), pages = pagesOf(f, true), t = pages.flatMap(p => p.text.map(q => q.t)), all = t.join(' '), said = JSON.stringify(spec);
    assert.ok(t.includes('What the design gives') && !t.includes('Performance') && /No limits on its performance are ordered\. .*for information, and no conditions of acceptance\./.test(all), said);
    assert.ok(!t.some(x => /^[≤≥] /.test(x) || /^(met|NOT MET)$/.test(x) || /^Yield:/.test(x)) && !/accepted when|compared with the limits|automatic|limits on page 1/.test(all), said); assert.ok(t.includes('no limits ordered on ρ(λ) or τ(λ)'), said);
    for (const r of suggestedLimits(f, filmSpec(f), f.make)) { const i = t.indexOf(r.label + ' (%)'); assert.deepEqual(t.slice(i + 1, i + 3), [r.where, limText(r.design, r.op)], said + ' ' + r.label); }
    // one given, and it alone is ordered
    const key = suggestedLimits(f, filmSpec(f), f.make)[0].key; f.make.limits[key] = 40; const one = pagesOf(f, true)[0].text.map(q => q.t); assert.equal(one.filter(x => /^[≤≥] /.test(x)).length, 1, said); assert.ok(one.includes('Performance') && !one.some(x => /no limits ordered/.test(x)));
  }
});
