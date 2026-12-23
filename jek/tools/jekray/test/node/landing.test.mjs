// Instagram visitors: who counts as one (core/src-tag.js fromIgTag), that every Instagram link opens the Michelson
// example with its sweep playing (ui/boot.js), when the note on a bench worked on may show (core/nudge.js workDue).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fromIgTag, srcTag } from '../../../shared/core/src-tag.js';
import { WORK_EDITS, WORK_MS, workDue } from '../../src/core/nudge.js';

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

test('the note on a bench worked on: signed out, not asked yet, ten edits or five minutes, never over a drag', () => {
  const due = o => workDue(Object.assign({ on: true, signedOut: true, asked: false, parts: 4, edits: WORK_EDITS, since: 5000, busy: false }, o));
  assert.equal(due({}), 'now');
  assert.equal(due({ edits: 1, since: 1000 }), 'later', 'one edit, just now: wait for more, or the five minutes');
  assert.equal(due({ edits: 1, since: WORK_MS }), 'now', 'five minutes after the first edit');
  assert.equal(due({ edits: 9, since: 60e3 }), 'later', 'nine edits in a minute: not yet');
  assert.equal(due({ busy: true }), 'later', 'mid-drag, a dialog or another prompt: looked at again');
  assert.equal(due({ edits: 0 }), '', 'nothing changed');
  assert.equal(due({ signedOut: false }), '', 'signed in, or not known yet');
  assert.equal(due({ asked: true }), '', 'once a session');
  assert.equal(due({ on: false }), '', 'no accounts here: an embed or the tests');
  assert.equal(due({ parts: 0 }), '', 'an empty bench');
});
