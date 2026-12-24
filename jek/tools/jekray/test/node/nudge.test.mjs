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
test('the note on a bench left for another: only as the other opens, never while someone builds', async () => {
  const { LEFT_MS, leftDue, quietNow } = await import('../../src/core/nudge.js');
  const calm = { held: false, open: false, typing: false, under: false };
  assert.equal(quietNow(calm), true);
  for (const k of Object.keys(calm)) assert.equal(quietNow({ ...calm, [k]: true }), false, k);
  const left = o => leftDue({ on: true, signedOut: true, asked: false, parts: 2, unsaved: true, kept: true, changed: false, since: 500, busy: false, ...o });
  assert.equal(left({}), 'now');
  assert.equal(left({ busy: true }), 'later', 'looked at again');
  for (const [o, why] of [[{ signedOut: false }, 'signed in, or not known'], [{ asked: true }, 'asked this session'], [{ parts: 0 }, 'nothing was on it'], [{ unsaved: false }, 'nothing to lose'],
    [{ kept: false }, 'not kept, as it says'], [{ changed: true }, 'building has begun'], [{ since: LEFT_MS + 1 }, 'the opening is long over'], [{ on: false }, 'no accounts here']]) assert.equal(left(o), '', why);
});
test('an edit never brings a note up: the bench left does, from opening another', () => {
  const nudges = readFileSync(join(src, 'io/nudges.js'), 'utf8'), edited = /export function benchEdited\(\) \{[\s\S]*?\n\}/.exec(nudges)[0];
  assert.doesNotMatch(edited, /setTimeout|workNudge|nudgeCard/);
  const asks = files(src).filter(f => !/(main|worker-main)\.js$/.test(f) && /\bworkLeft\(/.test(readFileSync(f, 'utf8'))).map(f => f.slice(src.length + 1)).sort();
  assert.deepEqual(asks, ['io/nudges.js', 'io/open.js']);
});
