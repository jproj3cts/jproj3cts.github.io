import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appHooks } from '../../../shared/core/app-hooks.js';
import { canRedo, canUndo, edit, film, redo, setFilm, undo } from '../../src/ui/designer.js';

// Observe the start of render without building a page. The browser suite checks the actual controls.
function start(t) {
  const events = [];
  globalThis.document = { getElementById(id) { assert.equal(id, 'filmBody'); events.push('draw'); return null; } };
  appHooks.filmChanged = () => events.push('changed');
  appHooks.filmBack = () => {};   // (the cloud's side of a step: which coating is back)
  t.after(() => { delete globalThis.document; delete appHooks.filmChanged; delete appHooks.filmBack; });
  setFilm({ name: 'A' }, true);
  events.length = 0;
  return events;
}

test('opening a film records a step even for identical input, and a fresh start clears both stacks', t => {
  const events = start(t);
  setFilm(film);
  assert.ok(canUndo());
  setFilm({ name: 'B', spec: { theta: 120 } });
  assert.equal(film.spec.theta, 89);
  assert.deepEqual(events, ['draw', 'draw']);
  undo();
  assert.equal(film.name, 'A');
  assert.ok(canUndo() && canRedo());
  setFilm({ name: 'C' }, true);
  assert.ok(!canUndo() && !canRedo());
  events.length = 0;
  undo();
  redo();
  assert.deepEqual(events, []);
});

test('normalised no-ops redraw without losing redo, and quiet changes keep an undo step', t => {
  const events = start(t);
  edit(f => { f.name = 'B'; f.spec.theta = 120; });
  assert.equal(film.spec.theta, 89);
  assert.deepEqual(events.splice(0), ['draw', 'changed']);
  undo();
  assert.equal(film.name, 'A');
  assert.deepEqual(events.splice(0), ['draw', 'changed']);
  edit(f => { f.spec.pol = 'invalid'; });
  assert.equal(film.spec.pol, 'avg');
  assert.ok(!canUndo() && canRedo());
  assert.deepEqual(events.splice(0), ['draw']);
  redo();
  assert.equal(film.name, 'B');
  assert.equal(film.spec.theta, 89);
  assert.deepEqual(events.splice(0), ['draw', 'changed']);
  undo();
  events.length = 0;
  edit(f => { f.name = 'C'; }, true);
  assert.ok(canUndo() && !canRedo());
  assert.deepEqual(events, ['draw']);
  undo();
  assert.equal(film.name, 'A');
  setFilm({ name: 'D' });
  assert.equal(canRedo(), false);
});

for (const action of ['setFilm', 'edit']) {
  test(action + ' keeps the latest 100 steps in order through undo and redo', t => {
    start(t);
    for (let i = 1; i <= 101; i++) {
      if (action === 'setFilm') setFilm({ name: String(i) });
      else edit(f => { f.name = String(i); });
    }
    for (let i = 100; i >= 1; i--) { undo(); assert.equal(film.name, String(i)); }
    assert.equal(canUndo(), false);
    for (let i = 2; i <= 101; i++) { redo(); assert.equal(film.name, String(i)); }
    assert.equal(canRedo(), false);
  });
}
