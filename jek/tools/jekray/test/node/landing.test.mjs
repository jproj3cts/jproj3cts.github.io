// Instagram visitors: who counts as one (core/src-tag.js fromIgTag), that every Instagram link opens the Michelson
// example with its sweep playing (ui/boot.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromIgTag, srcTag } from '../../../shared/core/src-tag.js';

const here = fileURLToPath(new URL('.', import.meta.url)), src = join(here, '../../src'), demos = join(here, '../../../demos');

test('an Instagram visit: a tag starting ig, or Instagram as the referrer, and nothing else', () => {
  for (const [q, r] of [['?src=ig-bio', ''], ['?src=IG-Michelson', ''], ['?src=ig', ''], ['', 'https://l.instagram.com/?u=x'], ['', 'https://www.instagram.com/']])
    assert.equal(fromIgTag(srcTag(q, r)), true, q + ' ' + r);
  for (const [q, r] of [['', ''], ['?src=fb-post', ''], ['?src=newsletter', 'https://instagram.com/'], ['', 'https://facebook.com/'], ['?src=big', ''], ['?probe=ig', '']])
    assert.equal(fromIgTag(srcTag(q, r)), false, q + ' ' + r);
});

test('every Instagram link opens the Michelson example, its sweep playing, with no note of reels', () => {
  const boot = readFileSync(join(src, 'ui/boot.js'), 'utf8');
  assert.match(boot, /fromIgTag\(srcTag\(location\.search, document\.referrer\)\)/, 'any ig tag, or Instagram as the referrer');
  assert.match(boot, /openDemo\('michelson'\)\.then\(\(\) => playAll\(\)\)/, 'the Michelson, its sweeps played');
  assert.ok(!existsSync(join(src, 'ui/reels.js')) && !existsSync(join(src, 'ui/landing.js')), 'the reels and their note are gone');
  const m = JSON.parse(readFileSync(join(demos, 'michelson.jekray'), 'utf8'));
  assert.ok(m.elements.some(e => e.sweeps && Object.keys(e.sweeps).length), 'the Michelson has a sweep to play');
});
