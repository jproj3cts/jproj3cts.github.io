// Sign-up prompts: when the return-visit card may show (core/nudge.js), the one weekly cap they share, and every
// prompt counted under a where-name the usage report knows, as a token the API takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NUDGE_DAYS, nudgeCapOk, offerDue, returnDue } from '../../src/core/nudge.js';

const DAY = 864e5, NOW = Date.UTC(2026, 9, 21, 12);
const due = o => returnDue(Object.assign({ on: true, restored: true, again: false, signedOut: true, parts: 3, busy: false, arrived: '&', last: 0, now: NOW }, o));

test('the return-visit card: a bench restored on a later visit, signed out, with parts, nothing else up', () => {
  assert.equal(due({}), true);
  assert.equal(due({ restored: false }), false, 'a fresh bench (the demo) is not restored');
  assert.equal(due({ again: true }), false, 'a reload in the same session');
  assert.equal(due({ signedOut: false }), false, 'signed in, or not known yet (the API out of reach)');
  assert.equal(due({ parts: 0 }), false, 'an empty bench');
  assert.equal(due({ busy: true }), false, 'the welcome note, a tour, another prompt or a dialog up');
  assert.equal(due({ on: false }), false, 'no accounts here: an embed or the tests');
});
test('not over a link that opens something of its own', () => {
  for (const a of ['#p=zABC&', '#s=ABCDEFGHIJ&', '#demo=michelson&', '&?demo=michelson', '#tour=focus&', '#examples&', '#pro&', '#benches&', '&?pack=https://x', '&?jekinvite=t', '&?jekauth=signed_in', '&?jekbilling=success'])
    assert.equal(due({ arrived: a }), false, a);
  for (const a of ['&', '&?src=ig-spectrometer', '#&', '&?probe=1']) assert.equal(due({ arrived: a }), true, a);
});
test('a free account is offered in a note only to someone known to be signed out', () => {
  assert.equal(offerDue({ on: true, known: true, signedIn: false }), true);
  assert.equal(offerDue({ on: true, known: false, signedIn: false }), false, 'the account still being looked up (or the API out of reach)');
  assert.equal(offerDue({ on: true, known: true, signedIn: true }), false, 'signed in');
  assert.equal(offerDue({ on: false, known: true, signedIn: false }), false, 'no accounts here');
});
test('one cap for all of them: once a week', () => {
  assert.equal(NUDGE_DAYS, 7);
  assert.equal(nudgeCapOk(null, NOW), true);
  assert.equal(nudgeCapOk('', NOW), true);
  assert.equal(nudgeCapOk(String(NOW - 6.9 * DAY), NOW), false);
  assert.equal(nudgeCapOk(String(NOW - 7 * DAY), NOW), true);
  assert.equal(nudgeCapOk('nonsense', NOW), true);
  assert.equal(due({ last: String(NOW - DAY) }), false);
  assert.equal(due({ last: String(NOW - 8 * DAY) }), true);
});

const here = fileURLToPath(new URL('.', import.meta.url)), src = join(here, '../../src');
const files = d => readdirSync(d).flatMap(f => statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith('.js') ? [join(d, f)] : []);
test('the note on a bench worked on opens only in a quiet moment', async () => {
  const { QUIET_MS, quietNow, workDue } = await import('../../src/core/nudge.js');
  const calm = { held: false, still: QUIET_MS, measuring: false, running: false, open: false, typing: false, under: false };
  assert.equal(quietNow(calm), true);
  for (const k of ['held', 'measuring', 'running', 'open', 'typing', 'under']) assert.equal(quietNow({ ...calm, [k]: true }), false, k);
  assert.equal(quietNow({ ...calm, still: QUIET_MS - 1 }), false, 'the pointer or a key a moment ago');
  assert.equal(quietNow({ ...calm, still: undefined }), false);
  // not dropped: looked at again
  assert.equal(workDue({ on: true, signedOut: true, asked: false, parts: 2, edits: 3, since: 0, busy: true }), 'later');
});
