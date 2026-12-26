// What the apps keep in this browser, as JEKsuite reads it (src/core/kept.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { KEPT_KEYS, keptHere } from '../../src/core/kept.js';

const store = o => k => (k in o ? (typeof o[k] === 'string' ? o[k] : JSON.stringify(o[k])) : null);
const [RAY, RAYLINK] = KEPT_KEYS.jekray;
test('work of no cloud bench, a cloud bench’s copy, and one with changes waiting', () => {
  const kept = keptHere(store({
    [RAY]: { cloudOf: null, keptBy: 'x', keptAt: 5, name: 'Mine', elements: [{ id: 'a' }] },
    [KEPT_KEYS.jekion[0]]: { cloudOf: 'b2', keptBy: 'x', keptAt: 9, cloudLink: { id: 'b2', dirty: true }, name: 'Trap', electrodes: [{}] },
    [KEPT_KEYS.jekcad[0]]: { cloudOf: 'b6', keptBy: 'x', keptAt: 7, cloudLink: { id: 'b6', dirty: false }, name: 'Mount', tabs: [{ features: [{}] }] },
  }));
  assert.deepEqual(kept, [{ app: 'jekion', name: 'Trap', at: 9, id: 'b2', waiting: true }, { app: 'jekcad', name: 'Mount', at: 7, id: 'b6', waiting: false }, { app: 'jekray', name: 'Mine', at: 5, id: null, waiting: false }]);
});
test('a cloud bench with changes not sent, by its own copy: said when the app\u2019s autosave is another bench\u2019s, and once when it is the same', () => {
  const own = id => ({ cloudOf: id, keptBy: 'y', keptAt: 6, cloudLink: { id, dirty: true }, name: 'Offline', elements: [{ id: 'a' }] });
  const o = { [RAY]: { cloudOf: 'b1', keptBy: 'x', keptAt: 5, cloudLink: { id: 'b1', dirty: false }, name: 'Here', elements: [{ id: 'a' }] }, [RAY + ':unsent:b7']: own('b7'), [RAY + ':unsent:b1']: own('b1'), [KEPT_KEYS.jekoptic[0] + ':unsent:b8']: own('b8') };
  assert.deepEqual(keptHere(store(o), Object.keys(o)).map(k => [k.app, k.id, k.waiting].join()).sort(), ['jekoptic,b8,true', 'jekray,b1,true', 'jekray,b7,true']);
  assert.match(readFileSync(new URL('../../../shared/io/earlier.js', import.meta.url), 'utf8'), /UNSENT_MARK = ':unsent:'/);
});
test('an empty bench is not work, on one tab or several; what cannot be read is passed over', () => {
  assert.deepEqual(keptHere(store({ [RAY]: { cloudOf: null, keptBy: 'x', name: 'Untitled bench', elements: [], fibres: [] }, [KEPT_KEYS.jekfilm[0]]: '{"half', [KEPT_KEYS.jekcad[0]]: { name: 'P', tabs: [{ features: [] }] } })), []);
  assert.equal(keptHere(store({ [RAY]: { name: 'Two tabs', elements: [], benches: [{ id: '1' }, { id: '2', elements: [{}] }] } })).length, 1);
});
test('an autosave from before it said what it is a copy of: the link kept beside it, of the same name', () => {
  const d = { name: 'Ring', elements: [{}] };
  assert.equal(keptHere(store({ [RAY]: d, [RAYLINK]: { id: 'b1', name: 'Ring', dirty: true } }))[0].id, 'b1');
  assert.equal(keptHere(store({ [RAY]: d, [RAYLINK]: { id: 'b1', name: 'Other' } }))[0].id, null);
});
test('the stores are the apps’ own', t => {
  const at = p => new URL('../../../' + p, import.meta.url), read = p => readFileSync(at(p), 'utf8');
  if (!['jekray', 'jekion', 'jekfilm', 'jekcad'].every(a => existsSync(at(a + '/src')))) return t.skip('the apps are not here');
  const [ray, opt] = [read('jekray/src/core/constants.js'), read('jekray/src/io/cloud.js')];
  assert.match(ray, new RegExp("STORE_KEY = appStoreKey\\('" + RAY + "'\\)")); assert.match(opt, new RegExp("CLOUD_KEY = appStoreKey\\('" + RAYLINK + "'\\)"));
  assert.match(ray, /k : k \+ '-' \+ PAGE_MODE/);
  for (const [app, mode] of [['jekoptic', 'optic'], ['jekrf', 'rf'], ['jekrfd', 'rfd']]) assert.deepEqual(KEPT_KEYS[app], [RAY + '-' + mode, RAYLINK + '-' + mode]);
  for (const [app, file, link] of [['jekfilm', 'shared/core/film.js', 'jekfilm/src/io/cloud.js'], ['jekion', 'jekion/src/core/units.js', 'jekion/src/io/cloud.js'], ['jekcad', 'jekcad/src/core/doc.js', 'jekcad/src/io/cloud.js']]) {
    assert.ok(read(file).includes("STORE_KEY = '" + KEPT_KEYS[app][0] + "'"), app); assert.ok(read(link).includes("_KEY = '" + KEPT_KEYS[app][1] + "'"), app);
  }
});
