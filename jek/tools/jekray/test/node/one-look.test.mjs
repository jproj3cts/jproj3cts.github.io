/* What a picture takes again as it was, and that it is what it would be worked out afresh: the parts written out for the
   trace's key, a housing's opening met by a beam, the circuits' answer within one look (engines/one-look.js), and the light
   of the bench at its drives' means. The work is counted, not timed. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { engine } from '../../headless.mjs';

const E = await engine(), T = E.TRACE, X = await import('../../src/engines/elec.js'), { LOOK, asOne, inLook, lookOver } = await import('../../src/engines/one-look.js');
const { CLOCK, setClockT } = await import('../../src/state/clock.js');
const P = () => E.ST.project, open = name => { E.EL.loadProject(JSON.parse(readFileSync(new URL('../usersim/files/' + name + '.jekray', import.meta.url)))); T.traceScene(); };
const live = t => { CLOCK.on = new Map(X.ELEC.driveAll().map(g => [g.id, null])); CLOCK.rate = 1; CLOCK.slow = false; setClockT(t); };
const steady = () => { CLOCK.on = null; CLOCK.live = false; setClockT(0); };

test('a part is written out for the key once, and again only when it has changed (TB-56)', () => {
  open('driven-24');
  const lit = P().elements.filter(e => e.type !== 'elec' && e.type !== 'draw').length, cuts = f => { const a = T.keyCuts; f(); return T.keyCuts - a; };
  T.traceKeyNow();
  assert.ok(lit > 60);
  assert.equal(cuts(() => { for (let i = 0; i < 20; i++) T.traceKeyNow(); }), 0, 'nothing changed');
  const e = P().elements.find(q => q.type === 'source'), x = e.x;
  assert.equal(cuts(() => { e.x += 1; T.traceKeyNow(); T.traceKeyNow(); }), 1, 'one part moved');
  assert.equal(cuts(() => { e.x = x; T.traceKeyNow(); }), 0, 'and put back');
});

test('the key kept is the key made afresh, whatever is done to the bench', () => {
  open('driven-24');
  let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n, els = P().elements, was = JSON.stringify(els);
  const undo = [], bad = [];
  for (let k = 0; k < 400; k++) {
    const e = els[rnd(els.length)], before = JSON.parse(JSON.stringify(e)), what = rnd(8);
    if (what === 0) e.x += rnd(9) - 4; else if (what === 1) e.name = 'n' + rnd(5); else if (what === 2) e.power = 1 + rnd(4);
    else if (what === 3) delete e.power; else if (what === 4) e.sweeps = { x: { min: rnd(9), max: 10 } }; else if (what === 5) { const v = e.angle; delete e.angle; e.angle = v; }      // (its settings in another order)
    else if (what === 6 && e.surfaces) e.surfaces[0].R = 20 + rnd(5); else e.hide3d = !e.hide3d;
    undo.push([e, before]);
    if (rnd(3) === 0) { const [q, b] = undo.pop(); for (const n of Object.keys(q)) delete q[n]; Object.assign(q, b); }
    if (!T.keyRight()) bad.push(k);
  }
  assert.deepEqual(bad, []);
  while (undo.length) { const [q, b] = undo.pop(); for (const n of Object.keys(q)) delete q[n]; Object.assign(q, b); }
  assert.equal(JSON.stringify(els), was); assert.ok(T.keyRight());
});

test('as a drive moves a mirror or a modulator, the openings its light does not meet otherwise are not worked out again', () => {
  open('driven-24');
  live(0.1); T.traceScene();
  const a = T.openWorked, n = 12;
  for (let i = 1; i <= n; i++) { setClockT(0.1 + 0.05 * i); T.traceScene(); }
  const each = (T.openWorked - a) / n;
  steady();
  assert.ok(each < 1, each + ' openings worked out a trace');
});

test('an opening\u2019s share is the same to the last digit whichever of two parts met alike asked first', () => {
  // (detectors alike met alike, in lines of their own: the page and a worker, tracing in orders of their own, kept shares a last digit apart)
  const s = { flat: true, el: { shape: 'disc', aperture: 9 }, maskMargin: (u, v) => 9 - Math.hypot(u, v) }, w = 19.19148669344755, c = 0.4737557980568896;
  const u0 = 5.94781213870678, k = -2.110793167;
  // the same plate and beam, worked out from places on the bench 80 mm apart
  const from = Y => Object.assign((x, y) => [(Y + u0 + x * k) - Y, 15 + y], { affine: true }), near = (f, g) => [[0, 0], [w, 0], [0, w]].every(([x, y]) => f(x, y).every((v, i) => v === g(x, y)[i]));
  let pairs = 0, apart = 0;
  for (let i = 0; i < 400; i++) {
    const f = from(0), g = Object.assign((x, y) => (near3(x, y) ? f(x, y) : from(80 * (i % 9) + i / 7)(x, y)), { affine: true }), a = 9 + i / 1000;
    const sa = { ...s, el: { shape: 'disc', aperture: a, offset: 'f' + i }, maskMargin: (u, v) => a - Math.hypot(u, v) }, sb = { ...sa, el: { ...sa.el, offset: 'g' + i } };
    assert.ok(near(f, g)); pairs++;
    if (T.openShare(sa, f, c, w).some((v, j) => v !== T.openShare(sb, g, c, w)[j])) apart++;
  }
  function near3(x, y) { return (x === 0 && (y === 0 || y === w)) || (x === w && y === 0); }
  assert.equal(apart, 0, apart + ' of ' + pairs);
});

test('within one look the circuits are asked once; between looks nothing is kept', () => {
  open('driven-24'); live(0.2); T.traceScene();
  const pds = P().elements.filter(e => e.type === 'detector').slice(0, 4), read = () => pds.map(e => X.shownReading(e));
  const alone = JSON.stringify(read()), made = LOOK.made;
  assert.equal(LOOK.made, made); assert.equal(LOOK.kept, null);
  LOOK.check = true; LOOK.wrong.length = 0;
  let one; const h = LOOK.hits;
  asOne(() => { one = JSON.stringify(read()); read(); read(); });
  LOOK.check = false;
  assert.equal(one, alone); assert.deepEqual(LOOK.wrong, []); assert.ok(LOOK.hits - h >= 2 * pds.length);
  assert.equal(LOOK.kept, null, 'let go at the end');
  asOne(() => { const s = X.solve(); assert.equal(X.solve(), s); });
  steady();
});

test('what a look keeps is let go when the clock, the trace or the bench under it moves on', () => {
  open('driven-24'); live(0.2); T.traceScene();
  asOne(() => {
    const e = P().elements.find(q => q.type === 'detector'), a = X.shownReading(e);
    assert.equal(X.shownReading(e), a);
    setClockT(0.31); T.traceScene();
    const b = X.shownReading(e);
    assert.notEqual(b, a);
    const n = LOOK.made; lookOver(); X.shownReading(e); assert.equal(LOOK.made, n, 'after lookOver nothing is kept');
  });
  // (an answer that moves on what it goes by while it is made is not kept)
  asOne(() => { let g = 0; const get = () => inLook('q', [g], () => inLook('r', [++g], () => g)); get(); const k = g; get(); assert.notEqual(g, k); });
  steady();
});

test('an answer that lands has the circuits worked out again, not the bench traced at its means again', () => {
  open('driven-24'); live(0.2); T.traceScene();
  X.solve(); const n = X.MEAN.traced, was = X.solve(), used = X.MEAN.kept.used;
  X.DRV.gen++;
  const R = X.solve();
  assert.notEqual(R, was); assert.equal(X.MEAN.traced, n); assert.equal(X.MEAN.kept.used, used + 1);
  assert.deepEqual([...R.light], [...was.light]);
  const e = P().elements.find(q => q.type === 'source'); e.power *= 2;
  T.traceScene(); X.solve();
  assert.equal(X.MEAN.traced, n + 1, 'another bench is traced');
  steady();
});
