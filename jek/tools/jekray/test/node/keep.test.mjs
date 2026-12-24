// Nothing is kept without an account (ui/pro.js keepHere): who may keep work in the browser, and that every place
// an app writes its work there asks first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hooks } from '../../src/core/hooks.js';
import { keepHere } from '../../../shared/ui/pro.js';
import { benchMark } from '../../../shared/io/cloud-save.js';
import { EARLIER_MAX, benchKeeper, keptHead, linkKept, thinned } from '../../../shared/io/earlier.js';

const TOOLS = new URL('../../../', import.meta.url);
const src = f => fs.readFileSync(new URL(f, TOOLS), 'utf8');
const fnBody = (text, name) => { const i = text.indexOf('function ' + name + '('); assert.ok(i >= 0, name + ' is there'); return text.slice(i, text.indexOf('\n}', i)); };

test('work is kept in the browser signed in or not (signed out too, so a bench shown to someone survives a reload)', () => {
  const was = hooks.account;
  try {
    for (const a of [{ on: false, signedIn: false, known: false }, { on: true, signedIn: true, known: true }, { on: true, signedIn: false, known: true }, { on: true, signedIn: false, known: false }]) {
      hooks.account = () => a;
      assert.equal(keepHere(), true, JSON.stringify(a));
    }
  } finally { hooks.account = was; }
  // the one switch that would turn signed-out keeping off again
  assert.match(src('shared/ui/pro.js'), /const KEEP_SIGNED_OUT = true;/);
});

test('JEKray: the autosave, the earlier versions and Open recent each ask before they write', () => {
  const auto = src('jekray/src/io/autosave.js'), recent = fnBody(src('jekray/src/io/recent.js'), 'noteRecent');
  assert.match(auto, /may: \(\) => [^\n]*keepHere\(\)/, 'the keeper asks');
  assert.match(fnBody(auto, 'scheduleSave'), /if \(!keepHere\(\)\) \{ workChanged\(\);/, 'a skipped autosave is told to the sign');
  assert.ok(recent.indexOf('keepHere()') >= 0 && recent.indexOf('keepHere()') < recent.indexOf('localStorage.setItem('), 'noteRecent');
});

/* a browser's store with a size, as far as a test needs one */
const store = (max = Infinity) => { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), removeItem: k => m.delete(k), setItem(k, v) { let n = v.length; for (const [a, b] of m) if (a !== k) n += b.length; if (n > max) throw new Error('QuotaExceededError'); m.set(k, String(v)); } }; };
const page = (o = {}) => { const P = { data: { name: 'B', elements: [{ x: 1 }] }, link: null, may: true, ...o }; P.k = benchKeeper({ store: 'S', snaps: 'N', bench: () => P.data, link: () => P.link, may: () => P.may, parts: d => d.elements.length }); return P; };
const xs = P => P.k.read().map(s => JSON.parse(s.json).elements[0].x);

test('the keeper writes nothing where work may not be kept, except what is handed to a sign-in', () => {
  globalThis.localStorage = store();
  const P = page({ may: false });
  P.k.write(); P.k.keep('Before'); P.k.closing(true);
  assert.equal(localStorage.m.size, 0);
  P.k.write(true);
  assert.equal(JSON.parse(localStorage.getItem('S')).name, 'B');
});

test('earlier versions: the state before a change after a pause, the one as the page closed, and never another tab\u2019s lost', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  globalThis.localStorage = store();
  const A = page(), put = (P, x) => { P.data = { name: 'B', elements: [{ x }] }; P.k.write(); };
  put(A, 1); t.mock.timers.tick(1000); put(A, 2); t.mock.timers.tick(1000); put(A, 3);
  assert.deepEqual(xs(A), [1], 'the first state is kept, not each change of a run of them');
  t.mock.timers.tick(3 * 60e3); put(A, 4);
  assert.deepEqual(xs(A), [3, 1], 'after a pause, the state before the change');
  A.k.closing(false);
  assert.deepEqual(xs(A), [4, 3, 1]);
  // two tabs: each finds the other's bench in the autosave and keeps it before writing its own
  const B = page(); B.k.begin(); t.mock.timers.tick(1000);
  put(B, 50); put(A, 5); put(B, 51); put(A, 6);
  assert.ok(xs(A).includes(51) && JSON.parse(localStorage.getItem('S')).elements[0].x === 6, String(xs(A)));
  assert.ok(xs(A).filter(x => x === 50 || x === 51).length === 1, 'one entry for a tab worked on beside this one');
});

test('earlier versions stay within their bounds, and a full store gives up copies before the work, and another tab\u2019s last of all', () => {
  const e = (t, why, size = 10) => ({ t, why, json: 'x'.repeat(size) });
  const long = Array.from({ length: 40 }, (_, i) => e(4000 - i * 100, i % 10 === 5 ? 'Before New' : 'Autosave'));
  const kept = thinned(long);
  assert.equal(kept.length, EARLIER_MAX);
  assert.deepEqual(kept.slice(0, 4), long.slice(0, 4));
  assert.equal(kept.filter(s => s.why === 'Before New').length, 4);
  assert.ok(thinned([e(3, 'a', 9e5), e(2, 'a', 9e5), e(1, 'a', 9e5)]).length === 2);
  globalThis.localStorage = store(1500);
  const A = page(), big = (P, c) => { P.data = { name: 'B', elements: [{ x: c, pad: c.repeat(400) }] }; };
  big(A, 'a'); A.k.write(); A.k.keep('one'); big(A, 'b'); A.k.write();
  A.data = { name: 'B', elements: [{ x: 'c', pad: 'c'.repeat(1100) }] }; A.k.write();
  assert.equal(JSON.parse(localStorage.getItem('S')).elements[0].x, 'c');
  const B = page(); big(B, 'd');
  assert.throws(() => B.k.write(), 'another tab\u2019s bench there is no room to keep is not written over');
  assert.equal(JSON.parse(localStorage.getItem('S')).elements[0].x, 'c');
});

test('the autosave carries its own link; one from before it did gives the link kept beside it only when the name is the same', () => {
  globalThis.localStorage = store();
  const A = page({ link: { id: 'b1', version: 3 } }); A.k.write();
  assert.deepEqual(linkKept(JSON.parse(A.k.begin()), { id: 'zz', name: 'B' }), { id: 'b1', version: 3 });
  assert.equal(linkKept({ name: 'B' }, { id: 'zz', name: 'Other' }), null);
  assert.equal(linkKept({ name: 'B' }, { id: 'zz', name: 'B' }).id, 'zz');
  assert.deepEqual(keptHead(localStorage.getItem('S')).keptAt > 0, true);
});

test('JEKray: Open recent lists kept files only where keepHere allows, and Earlier versions is open to all', () => {
  const fill = fnBody(src('jekray/src/io/recent.js'), 'fillRecent');
  assert.match(fill, /out = !keepHere\(\), list = readRecent\(\)\.filter\(r => !out \|\| r\.kind === 'example'\)/);
  assert.match(src('jekray/src/ui/news.js'), /getElementById\('btnSnaps'\)\.addEventListener\('click', \(\) => \{ fill\(\); dlg\.showModal\(\); \}\)/);
  assert.doesNotMatch(src('jekray/page.html'), /id="btnSnaps"[^>]*data-need=/);
});


test('the sign beside Save is made only for someone signed out for sure, in an app whose Save needs an account or a plan', () => {
  const sign = fnBody(src('shared/ui/pro.js'), 'keepSign');
  assert.match(sign, /a\.on && a\.known && !a\.signedIn && save && save\.dataset\.need/);
  assert.match(sign, /appHooks\.exportSignIn\('keep your work'\)/);
  assert.match(src('jekray/page.html'), /id="btnSave"[^>]*data-need="(account|pro)"/);
});

test('whether the bench has changes not saved is kept with it, for the page opened next, and is no part of the bench', () => {
  globalThis.localStorage = store();
  let un = true;
  const P = page(), kept = () => JSON.parse(localStorage.getItem('S'));
  P.k = benchKeeper({ store: 'S', snaps: 'N', bench: () => P.data, link: () => null, may: () => true, parts: d => d.elements.length, unsaved: () => un });
  P.k.write(); assert.equal(kept().unsaved, true);
  const mark = benchMark(localStorage.getItem('S'));
  un = false; P.k.write(); assert.ok(!('unsaved' in kept())); assert.equal(benchMark(localStorage.getItem('S')), mark);
  un = true; P.k.write(); P.k.closing(false);
  assert.ok(!P.k.read()[0].json.includes('unsaved'), 'not in Earlier versions');
});
test('where the paused sweeps began is kept with the bench, for a reload to offer the way back, and is no part of the bench (SP-261)', () => {
  globalThis.localStorage = store();
  let swept = [['L', 'x', 0]];
  const P = page(), kept = () => JSON.parse(localStorage.getItem('S'));
  P.k = benchKeeper({ store: 'S', snaps: 'N', bench: () => P.data, link: () => null, may: () => true, parts: d => d.elements.length, swept: () => swept });
  P.k.write(); assert.deepEqual(kept().swept, [['L', 'x', 0]]);
  const mark = benchMark(localStorage.getItem('S'));
  swept = []; P.k.write(); assert.ok(!('swept' in kept())); assert.equal(benchMark(localStorage.getItem('S')), mark);
  swept = [['L', 'x', 0]]; P.k.write(); P.k.closing(false);
  assert.ok(!P.k.read()[0].json.includes('swept'), 'not in Earlier versions');
  assert.match(src('jekray/src/ui/boot.js'), /loadProject\(kept\);[^\n]*sweepsCarry\(\[\], kept\.swept\)/, 'taken up by the page that restores it');
});
