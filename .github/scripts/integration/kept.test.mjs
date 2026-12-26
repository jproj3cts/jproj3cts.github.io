// JEKsuite reads what each app keeps in this browser (jeksuite/src/core/kept.js): its keys are the apps' own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEPT_KEYS } from '../../../jek/tools/jeksuite/src/core/kept.js';

const [RAY, RAYLINK] = KEPT_KEYS.jekray;
test('the stores are the apps’ own', () => {
  const at = p => new URL('../../../jek/tools/' + p, import.meta.url), read = p => readFileSync(at(p), 'utf8');
  const [ray, opt] = [read('jekray/src/core/constants.js'), read('jekray/src/io/cloud.js')];
  assert.match(ray, new RegExp("STORE_KEY = appStoreKey\\('" + RAY + "'\\)")); assert.match(opt, new RegExp("CLOUD_KEY = appStoreKey\\('" + RAYLINK + "'\\)"));
  assert.match(ray, /k : k \+ '-' \+ PAGE_MODE/);
  for (const [app, mode] of [['jekoptic', 'optic'], ['jekrf', 'rf'], ['jekrfd', 'rfd']]) assert.deepEqual(KEPT_KEYS[app], [RAY + '-' + mode, RAYLINK + '-' + mode]);
  for (const [app, file, link] of [['jekfilm', 'shared/core/film.js', 'jekfilm/src/io/cloud.js'], ['jekion', 'jekion/src/core/units.js', 'jekion/src/io/cloud.js'], ['jekcad', 'jekcad/src/core/doc.js', 'jekcad/src/io/cloud.js']]) {
    assert.ok(read(file).includes("STORE_KEY = '" + KEPT_KEYS[app][0] + "'"), app); assert.ok(read(link).includes("_KEY = '" + KEPT_KEYS[app][1] + "'"), app);
  }
});
