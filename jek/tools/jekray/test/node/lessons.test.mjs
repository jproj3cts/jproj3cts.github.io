/* Guided Labs (core/lessons.js): a lesson file from someone else read safely, and the sums the readings go through. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanLesson, lessonCsv, fitDelays, fringeSpacing } from '../../src/core/lessons.js';
import { normElement } from '../../src/state/elements.js';

const lesson = () => ({
  format: 'jeklab', version: 5, id: 'course1', kind: 'custom', title: 'A lens',
  bench: { format: 'jekray', version: 1, name: 'A lens', elements: [{ id: 's', type: 'source', name: 'Laser', x: -50, y: 0, angle: 0 }, { id: 'm', type: 'mirror', name: 'Mirror', x: 20, y: 0, angle: 180 }] },
  pages: [{ stage: 0, title: 'Purpose', text: 'Look.', art: 'none', eq: '', action: '', target: null }, { stage: 2, title: 'Build', text: 'Place.', art: 'layout', eq: '', action: 'align', target: null }],
  controls: [{ key: '1.angle', min: 170, max: 190 }], pinned: ['1.map'],
});

test('a lesson as JEKray writes it comes back the same', () => {
  const l = lesson(), c = cleanLesson(JSON.parse(JSON.stringify(l)), normElement);
  assert.deepEqual(c.pages, l.pages); assert.deepEqual(c.controls, l.controls); assert.deepEqual(c.pinned, l.pinned);
  assert.deepEqual(c.bench.elements.map(e => [e.id, e.type, e.name, e.x, e.angle]), [['s', 'source', 'Laser', -50, 0], ['m', 'mirror', 'Mirror', 20, 180]]);
  assert.deepEqual(cleanLesson(JSON.parse(JSON.stringify(c)), normElement), c, 'read again, it does not change');
  assert.equal(c.placement, 'set', 'a lesson that does not say has marked places');
  assert.equal(c.sweeps, true); assert.equal(cleanLesson({ ...l, sweeps: false }, normElement).sweeps, false);
});

test('nothing but a number stands where a number belongs, and nothing a lesson does not have comes through', () => {
  const x = '<img src=x onerror="alert(1)">', l = lesson();
  Object.assign(l.bench.elements[1], { x, y: x, angle: x, type: 'mirror', onclick: x });
  Object.assign(l.pages[1], { target: x, art: x, action: x, stage: x, html: x });
  l.controls = [{ key: '1.x"' + x, min: 0, max: 1 }, { key: '1.x', min: x, max: 1 }, null, { key: '1.angle', min: 1, max: 2, more: x }];
  l.pinned = ['1."' + x, 7, '1.map']; l.id = x; l.extra = x;
  const c = cleanLesson(l, normElement), [, m] = c.bench.elements;
  for (const k of ['x', 'y', 'angle']) assert.ok(Number.isFinite(m[k]), k);
  assert.deepEqual(c.pages[1], { stage: 0, title: 'Build', text: 'Place.', eq: '', art: 'none', action: '', target: null });
  assert.deepEqual(c.controls, [{ key: '1.angle', min: 1, max: 2 }]); assert.deepEqual(c.pinned, ['1.map']);
  assert.match(c.id, /^[\w-]*$/); assert.ok(!('extra' in c)); assert.ok(!('onclick' in m));
  assert.ok(!/[<>]/.test(JSON.stringify(c)), 'no markup is left anywhere in it');
});

test('free placement is a teacher’s own lab’s alone, held to real amounts of light', () => {
  const light = [{ n: 1, mw: 0.8 }, { n: 9, mw: 1 }, { n: 0, mw: -1 }, { n: 0, mw: '<b>' }, null], c = cleanLesson({ ...lesson(), placement: 'free', light }, normElement);
  assert.equal(c.placement, 'free'); assert.deepEqual(c.light, [{ n: 1, mw: 0.8 }]);
  assert.equal(cleanLesson({ ...lesson(), placement: 'x' }, normElement).placement, 'set');
  assert.equal(cleanLesson({ ...lesson(), kind: 'slits', placement: 'free' }, normElement).placement, 'set');
});

test('the readings as CSV: quoted where they must be, and no name runs as a formula in the teacher’s spreadsheet', () => {
  assert.equal(lessonCsv([['name', 'L'], ['Ada, "L"', 500], ['=HYPERLINK("x")', -1.5], ['-1+1', NaN], ['', 0]]),
    '\ufeffname,L\r\n"Ada, ""L""",500\r\n"\'=HYPERLINK(""x"")",-1.5\r\n\'-1+1,\r\n,0\r\n');
});

test('a file that is no lesson says so', () => {
  const bad = (f, re) => assert.throws(() => cleanLesson(f, normElement), re);
  for (const f of [null, 7, 'x', {}, { format: 'jekray' }]) bad(f, /not a Guided Labs lesson/);
  bad({ ...lesson(), version: 6 }, /newer version/); bad({ ...lesson(), title: ' ' }, /incomplete/); bad({ ...lesson(), pages: [] }, /incomplete/);
  bad({ ...lesson(), kind: 'other' }, /incomplete/); bad({ ...lesson(), pages: Array(201).fill(lesson().pages[0]) }, /too large/);
  bad({ ...lesson(), bench: { format: 'jekray', elements: [{ type: 'no-such-part' }, null] } }, /no parts/);
  bad({ ...lesson(), pdf: 'PHNjcmlwdD4=' }, /not a PDF/); assert.equal(cleanLesson({ ...lesson(), pdf: 'JVBERi0xLjQ=' }, normElement).pdf, 'JVBERi0xLjQ=');
});

test('the page opens a lesson, and lists the ones kept, only through cleanLesson', () => {
  const src = readFileSync(new URL('../../src/ui/guided-labs.js', import.meta.url), 'utf8');
  assert.match(src, /const l=cleanLesson\(file,normElement\);valid\(l\);/);
  assert.match(src, /personal=labs\.result\.flatMap\(l=>\{try\{return \[cleanLesson\(l,normElement\)\]/);
});

test('the speed of light from delays that lie on a line, and no answer from one position', () => {
  const c = 299792458, rows = [400, 600, 800, 1000, 1200].map(L => ({ L, y: 1.7 + 2e6 * L / c })), f = fitDelays(rows);
  assert.ok(Math.abs(f.v / c - 1) < 1e-12); assert.ok(Math.abs(f.b - 1.7) < 1e-9); assert.ok(f.sv / c < 1e-9);
  // scatter of the cursor's 10 ps grid: within three of the standard errors it gives
  const g = fitDelays(rows.map(r => ({ L: r.L, y: Math.round(r.y * 100) / 100 }))); assert.ok(Math.abs(g.v - c) < 3 * g.sv, g.v + ' ± ' + g.sv);
  assert.equal(fitDelays([{ L: 400, y: 3 }]), null); assert.equal(fitDelays([{ L: 400, y: 3 }, { L: 400, y: 4 }]), null);
});

test('the fringe spacing of cos² fringes, and none where there is one peak', () => {
  const x = Array.from({ length: 2001 }, (_, i) => (i - 1000) / 200), p = 0.633, cut = f => ({ x, I: x.map(f) });
  assert.ok(Math.abs(fringeSpacing(cut(u => Math.cos(Math.PI * u / p) ** 2)).y / p - 1) < 1e-4);
  assert.equal(fringeSpacing(cut(u => Math.exp(-u * u))), null); assert.equal(fringeSpacing(null), null);
});

test('a lab from a link is read through cleanLesson too, and what is sent or exported leaves out the link itself', () => {
  const src = readFileSync(new URL('../../src/ui/guided-labs.js', import.meta.url), 'utf8');
  assert.match(src, /l=cleanLesson\(r\.lab,normElement\);valid\(l\)/);
  assert.equal((src.match(/const \{link,\.\.\.lab\}=l/g) || []).length, 2);
  assert.doesNotMatch(src, /begin\((r\.lab|lab)\b/);
});
