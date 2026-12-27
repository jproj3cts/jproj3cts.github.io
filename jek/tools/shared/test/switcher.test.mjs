// JEKsuite's mark in every app's bar (shared/ui/switcher.js): each app has it, says which it is, and imports no app for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8'), src = read('shared/ui/switcher.js');
test('the switcher is in every app, and imports only what is shared', () => {
  assert.ok([...src.matchAll(/from '([^']+)'/g)].every(m => /^(\.\/|\.\.\/core\/)/.test(m[1])));
  for (const [app, file] of [['jekray', 'src/io/cloud.js'], ['jekion', 'src/ui/actions.js'], ['jekfilm', 'src/io/cloud.js'], ['jekcad', 'src/io/cloud.js'], ['jeksuite', 'src/ui/home.js']]) {
    if (!existsSync(new URL('../../' + app, import.meta.url))) continue;   // (run with one app alone)
    assert.ok(JSON.parse(read(app + '/order.json')).includes('../../shared/ui/switcher.js'), app);
    assert.match(read(app + '/page.html'), /class="rt-switch" id="btnSpace" href="\/jek\/tools\/jeksuite\.html"/, app);
    assert.match(read(app + '/' + file), /wireSwitcher\(/, app);
  }
});
test('each place opens in its own named tab; the experimental apps say so', () => {
  const rows = [...src.matchAll(/\{ id: '(\w+)'.*?tab: '(\w+)'/g)].map(m => m[1] + ':' + m[2]);
  assert.deepEqual(rows, ['home:jeksuite', 'files:jeksuite', 'jekray:jekray', 'jekoptic:jekoptic', 'jekfilm:jekfilm', 'jekcad:jekcad', 'jekrf:jekrf', 'jekrfd:jekrfd', 'jekion:jekion']);
  assert.equal([...src.matchAll(/exp: '/g)].length, 3);
});
