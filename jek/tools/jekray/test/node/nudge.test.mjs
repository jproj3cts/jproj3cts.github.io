// Sign-up prompts and the weekly cap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NUDGE_DAYS, nudgeCapOk, returnDue } from '../../src/core/nudge.js';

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
