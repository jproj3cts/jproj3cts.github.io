// Saving a cloud bench (io/cloud-save.js), against a stand-in for the API that answers as the deployed one does: a save on
// an older version is refused, and a version is in the history only when it was saved as a kept one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeNew, placeNow } from '../../../shared/core/bench-place.js';
import { KEEPALIVE_MAX, PLAN_ENDED, SIGNED_OUT, barSave, savedWords, benchMark, cloudSaver, meetHow, nameToSend, saveOver } from '../../../shared/io/cloud-save.js';

const T = (x, more = {}) => JSON.stringify({ format: 'jekray', name: 'B', saved: 'now', view: { cx: x }, elements: [{ x }], ...more });
const X = text => JSON.parse(text).elements[0].x;
/* the API; keeps: one from migration 0025 on, which keeps what a save goes over, else one from before */
function cloud(content = T(1), keeps = false) {
  const C = { name: 'B', v: [null, content], kept: new Set([1]), labels: {}, by: { id: 'me', name: 'Jo' }, lease: null, puts: [], before: null, sent: 0 };
  const fail = (status, code, more) => Object.assign(new Error(code), { status, code }, more);
  C.head = () => C.v.length - 1;
  C.save = (text, by = C.by) => { C.v.push(text); C.by = by; return C.head(); };
  C.api = async (path, o = {}) => {
    if (C.down) throw fail(500, 'down');
    if (C.out) throw fail(401, 'unauthorized');
    if (C.offline) throw new Error('no connection');
    if (path.endsWith('/lease')) { const take = JSON.parse(o.body).take; if (take) C.lease = null; return { held: !C.lease, editing: C.lease, version: C.head(), updated_by: C.by, ...(keeps ? { name: C.name, keeps: true } : {}) }; }
    if (path.endsWith('/versions')) return { versions: [...C.kept].map(version => ({ version })) };
    if (o.method !== 'PUT') return { id: 'b', name: C.name, version: C.head(), content: C.v[C.head()], updated_by: C.by };
    if (C.before) { const f = C.before; C.before = null; f(); }
    const b = JSON.parse(o.body), on = +o.headers['If-Match'].replace(/"/g, '');
    C.puts.push({ on, name: b.name, keepalive: !!o.keepalive, over: b.over, keep: b.keep });
    if (C.lease) throw fail(423, 'locked', { editing: C.lease });
    let kept = null;
    if (keeps && (on !== C.head() ? b.over : b.keep)) { kept = C.head(); C.kept.add(kept); C.labels[kept] = C.by.id === 'me' ? 'From another tab or device' : 'Saved by ' + C.by.name; }
    else if (on !== C.head()) throw fail(409, 'conflict', { version: C.head(), updated_by: C.by });
    C.save(b.content, { id: 'me', name: 'Jo' }); if (b.name !== undefined) C.name = b.name;
    if (b.checkpoint) { C.kept.add(C.head()); if (b.label) C.labels[C.head()] = b.label; }
    if (C.lost) { C.lost = false; throw new Error('no answer'); }
    return { version: C.head(), name: C.name, ...(keeps ? { kept } : {}) };
  };
  return C;
}
/* a page with a bench open from the cloud */
function tab(C, link) {
  const P = { text: C.v[C.head()], name: C.name, asked: [], said: [], toasts: [] };
  P.app = { thing: 'bench', api: C.api, link: () => P.link, setLink: l => { P.link = l; }, on: () => true, me: () => 'me', content: () => P.text, name: () => P.name, setName: n => { P.name = n; }, keep() { P.stored = JSON.stringify(P.link); },
    say: t => P.said.push(t), toast: t => P.toasts.push(t), open: async (id, still) => { const h = await C.api('/v1/benches/b'); if (still && !still()) return false; P.text = h.content; P.name = h.name; P.link = P.s.linked({ id: 'b', version: h.version, name: h.name, dirty: false }); return true; },
    unlink() {}, ask: (head, words, answers) => { P.asked.push(words); P.answers = answers; }, unask() {}, lease() {}, askLock() { P.lockAsked = true; }, saved() {}, kept: (l, v) => { P.kept = v; }, refused() {}, signedOut() {}, release() {}, stay: () => { P.stays = (P.stays || 0) + 1; return null; }, forget() { P.forgot = (P.forgot || 0) + 1; }, atWork: () => !!P.working };
  P.s = cloudSaver(P.app);
  P.link = link || P.s.linked({ id: 'b', version: C.head(), name: C.name, dirty: false });
  P.edit = x => { P.text = T(x); P.s.edited(); };
  P.stop = () => { P.s.relink(null); };
  return P;
}
const inHistory = C => [...C.kept].map(v => X(C.v[v]));

test('a mark: the same for a bench looked at from elsewhere, renamed or saved later; another for a part moved', () => {
  assert.equal(benchMark(T(1)), benchMark(JSON.stringify({ ...JSON.parse(T(1)), saved: 'later', name: 'C', view: { cx: 9 }, tab: 'b2' })));
  assert.notEqual(benchMark(T(1)), benchMark(T(2)));
});
test('the name is sent only when it was changed here', () => {
  assert.equal(nameToSend({ name: 'Cloud', named: 'A' }, 'A'), undefined);
  assert.equal(nameToSend({ name: 'Cloud', named: 'A' }, 'B'), 'B');
  assert.equal(nameToSend({ name: 'Cloud' }, 'Cloud'), undefined);
});
test('what a newer version is to this copy', () => {
  const link = { base: benchMark(T(1)), sent: [benchMark(T(2))] };
  assert.equal(meetHow(link, T(3), T(3)), 'same');
  assert.equal(meetHow(link, T(2), T(3)), 'own');
  assert.equal(meetHow(link, T(5), T(1)), 'newer');
  assert.equal(meetHow(link, T(5), T(3)), 'ask');
});
test('saved over: the newer one goes into the history first, whatever arrives in between, and is not put there twice', async () => {
  const C = cloud(); C.save(T(2));
  const put = (v, body) => C.api('/v1/benches/b', { method: 'PUT', headers: { 'If-Match': String(v) }, body: JSON.stringify(body) });
  C.before = () => C.save(T(3));
  const r = await saveOver({ api: C.api, id: 'b', put, body: { content: T(9) }, seen: 1, label: () => 'From another tab or device' });
  assert.equal(X(C.v[C.head()]), 9);
  assert.deepEqual(inHistory(C), [1, 3], 'the one that was there when it was saved over');
  assert.equal(X(C.v[r.kept]), 3); assert.equal(C.labels[r.kept], 'From another tab or device');
  const n = C.head();
  C.kept.add(n);
  await saveOver({ api: C.api, id: 'b', put, body: { content: T(10) }, seen: 1, label: () => '' });
  assert.equal(C.head(), n + 1, 'already in the history: only this save');
});
for (const keeps of [false, true]) test('two tabs: the second to save is asked, and its save writes over nothing until answered; the API ' + (keeps ? 'keeps what is written over, in one save' : 'from before: kept in two'), async () => {
  const C = cloud(T(1), keeps), A = tab(C), B = tab(C); await B.s.leaseRenew();
  A.edit(2); B.edit(3);
  assert.equal(await A.s.push(), true);
  assert.equal(await B.s.push({ quiet: true }), false);
  assert.equal(B.asked.length, 1); assert.equal(X(C.v[C.head()]), 2);
  assert.equal(await B.s.push({ quiet: true }), false); assert.equal(await B.s.push({ keepalive: true }), false);
  assert.equal(X(C.v[C.head()]), 2); assert.equal(B.asked.length, 1, 'asked once');
  B.answers.mine(); await new Promise(r => setTimeout(r, 20));
  assert.equal(X(C.v[C.head()]), 3); assert.ok(inHistory(C).includes(2)); assert.ok(B.kept);
  assert.equal(C.puts.filter(p => p.over).length, keeps ? 1 : 0);
  A.stop(); B.stop();
});
test('another tab\u2019s save is never taken for this one\u2019s own; the closing save whose answer was lost is', async () => {
  const C = cloud(), A = tab(C);
  A.edit(2); C.lost = true;
  assert.equal(await A.s.push({ keepalive: true }), false);
  const B = tab(C, JSON.parse(A.stored)); B.text = T(4); B.s.edited();          // the page opened next, with the link the autosave kept
  assert.equal(await B.s.push(), true);
  assert.equal(B.asked.length, 0); assert.equal(X(C.v[C.head()]), 4);
  A.stop(); B.stop();
});
test('a tab with nothing of its own follows; one with changes is asked by the lease\u2019s renewal, before it writes', async () => {
  const C = cloud(), A = tab(C), B = tab(C);
  C.save(T(7)); await A.s.leaseRenew();
  assert.equal(X(A.text), 7);
  B.edit(3); const puts = C.puts.length; await B.s.leaseRenew(); await B.s.leaseRenew();
  assert.equal(B.asked.length, 1); assert.equal(C.puts.length, puts); assert.equal(X(B.text), 3);
  A.stop(); B.stop();
});
test('a newer version waits for the hands to be off the bench, and leaves nothing to undo behind it; the same bench is not opened again', async () => {
  const C = cloud(), A = tab(C);
  A.working = true; C.save(T(7)); await A.s.leaseRenew();
  assert.equal(X(A.text), 1); assert.match(A.said.at(-1), /newer version/); assert.equal(A.forgot, undefined);
  A.working = false; await new Promise(r => setTimeout(r, 900));
  assert.equal(X(A.text), 7); assert.equal(A.forgot, 1); assert.equal(A.stays, 1);
  C.save(T(7, { view: { cx: 99 } })); await A.s.leaseRenew();
  assert.equal(JSON.parse(A.text).view.cx, 7, 'looked at from elsewhere: this tab keeps its own view'); assert.equal(A.forgot, 1); assert.equal(A.link.version, C.head());
  A.stop();
});
test('an edit made while a save is on its way is still to be saved', async () => {
  const C = cloud(), A = tab(C);
  A.edit(2); const going = A.s.push(); A.edit(3); await going;
  assert.equal(A.link.dirty, true); assert.equal(await A.s.push(), true); assert.equal(A.link.dirty, false); assert.equal(X(C.v[C.head()]), 3);
  A.stop();
});
test('a name given in the cloud is the one shown, and is never put back', async () => {
  const C = cloud(), A = tab(C); C.name = 'Renamed';
  A.edit(2); await A.s.push();
  assert.equal(C.name, 'Renamed'); assert.equal(A.name, 'Renamed');
  A.name = 'Mine'; await A.s.push(); assert.equal(C.name, 'Mine');
  A.stop();
});
test('a name given on another computer comes with the lease\u2019s renewal; one given here meanwhile stays', async () => {
  const C = cloud(T(1), true), A = tab(C); C.name = 'Renamed';
  await A.s.leaseRenew(); assert.equal(A.name, 'Renamed'); assert.equal(A.link.dirty, false);
  C.name = 'Again'; A.name = 'Mine'; await A.s.leaseRenew(); assert.equal(A.name, 'Mine');
  A.stop();
});
for (const keeps of [false, true]) test('Undo past another bench gives back that one\u2019s link; past a newer version of the same, keeps that version first' + (keeps ? ', by the API' : ''), async () => {
  const C = cloud(T(1), keeps), A = tab(C), before = placeNow();
  A.text = T(50); A.s.leave(T(1), 'B');                               // a file opened over it
  assert.equal(A.link, null);
  A.text = T(1); A.s.backTo(before);
  assert.equal(A.link.id, 'b'); assert.equal(A.link.dirty, false);
  C.save(T(6)); await A.app.open('b'); A.link.dirty = false;
  const at = placeNow(); placeNew({ id: 'b', version: 1 });
  A.text = T(1); A.s.backTo(at); await A.s.leaseRenew(); assert.equal(await A.s.push(), true);
  assert.equal(X(C.v[C.head()]), 1); assert.ok(inHistory(C).includes(6), 'the newer one is kept: ' + inHistory(C));
  A.stop();
});
for (const keeps of [false, true]) test('another cloud bench opened in its place: the last changes go up to their own, and Undo has the link back; a newer version of the same one sends nothing' + (keeps ? ', by the API' : ''), async () => {
  const C = cloud(T(1), keeps), A = tab(C), before = placeNow(); await A.s.leaseRenew(); await new Promise(r => setTimeout(r, 20));
  A.edit(2); A.text = T(50); A.s.leave(T(2), 'B', 'other');
  assert.equal(A.link.id, 'b', 'the app gives the other one\u2019s link next'); await new Promise(r => setTimeout(r, 20));
  A.s.relink(A.s.linked({ id: 'other', version: 1, name: 'Other', dirty: false }));
  assert.equal(X(C.v[C.head()]), 2); assert.equal(C.puts.length, 1); assert.notEqual(placeNow(), before);
  A.text = T(2); A.s.backTo(before); assert.equal(A.link.id, 'b'); assert.equal(A.link.dirty, false); assert.equal(A.link.version, C.head());
  A.edit(3); A.s.leave(T(3), 'B', 'b'); A.s.leave(T(3), 'B', true); await new Promise(r => setTimeout(r, 20)); assert.equal(C.puts.length, 1);
  // offline: nothing is said to have gone
  C.offline = true; A.s.leave(T(3), 'B', 'other'); await new Promise(r => setTimeout(r, 20)); assert.match(A.toasts.at(-1), /did not reach the cloud/); assert.equal(X(C.v[C.head()]), 2);
  A.stop();
});
for (const keeps of [false, true]) test('someone else\u2019s lease: nothing saved, the work goes on; taken over, theirs is kept under their name' + (keeps ? ', by the API' : ''), async () => {
  const C = cloud(T(1), keeps), A = tab(C), sam = { id: 'sam', name: 'Sam' };
  C.lease = sam; await A.s.leaseRenew(); A.edit(2);
  assert.equal(await A.s.push({ checkpoint: true }), false); assert.equal(C.puts.length, 0); assert.ok(A.lockAsked); assert.equal(A.link.dirty, true);
  C.save(T(8), sam); await A.s.leaseRenew();
  assert.equal(X(A.text), 2); assert.equal(A.asked.length, 0);
  await A.s.takeOver();
  assert.equal(X(C.v[C.head()]), 2); assert.ok(inHistory(C).includes(8)); assert.ok(Object.values(C.labels).includes('Saved by Sam'));
  A.stop();
});
test('offline: neither the lease nor a save stops the work, and it goes up when the connection is back', async () => {
  const C = cloud(), A = tab(C); C.offline = true;
  await A.s.leaseRenew(); A.edit(2); assert.equal(await A.s.push(), false);
  assert.match(A.said.at(-1), /^Offline/); assert.equal(A.link.dirty, true);
  C.offline = false; assert.equal(await A.s.push(), true); assert.equal(X(C.v[C.head()]), 2);
  A.stop();
});
test('a save as the page closes is kept alive only when it fits, counted in bytes', async () => {
  const C = cloud(), A = tab(C);
  A.edit(2); await A.s.push({ keepalive: true });
  A.text = T(3, { notes: '\u00b5'.repeat(KEEPALIVE_MAX / 2) }); await A.s.push({ keepalive: true });
  assert.deepEqual(C.puts.map(p => p.keepalive), [true, false]);
  A.stop();
});

test('someone else\u2019s autosave opened here and then changed is kept by the first save that replaces it, and only that', async () => {
  for (const keeps of [false, true]) {
    const C = cloud(T(1), keeps); C.save(T(2), { id: 'sam', name: 'Sam' });              // (Sam's, by itself: in no history)
    const P = tab(C); if (keeps) await P.s.leaseStart();
    P.edit(3); assert.equal(await P.s.push({}), true);
    assert.deepEqual(inHistory(C), [1, 2]); assert.deepEqual(Object.values(C.labels), ['Saved by Sam']);
    P.edit(4); await P.s.push({}); P.edit(5); await P.s.push({});
    assert.deepEqual(inHistory(C), [1, 2], 'its own saves are not kept each time'); assert.equal(X(C.v[C.head()]), 5);
    // Sam saves over it, it is followed here, and changed again: that one is kept too
    C.save(T(6), { id: 'sam', name: 'Sam' }); P.link.dirty = false; await P.s.leaseRenew(); assert.equal(X(P.text), 6);
    P.edit(7); await P.s.push({}); assert.deepEqual(inHistory(C), [1, 2, 6]);
    // the last changes as another bench takes its place: the same
    C.save(T(8), { id: 'sam', name: 'Sam' }); P.link.dirty = false; await P.s.leaseRenew(); assert.equal(X(P.text), 8);
    P.edit(9); await P.s.sendLeft(P.link, P.text, P.name); assert.deepEqual(inHistory(C), [1, 2, 6, 8]); assert.equal(X(C.v[C.head()]), 9);
    P.stop();
  }
});
test('kept in the history already: an API that keeps nothing by itself is asked once, and the page\u2019s closing save is the plain one', async () => {
  const C = cloud(), P = tab(C); await P.s.leaseStart(); await new Promise(r => setTimeout(r));
  assert.equal(P.link.safe, 1);
  P.edit(2); await P.s.push({ keepalive: true }); assert.equal(C.puts.length, 1); assert.equal(X(C.v[C.head()]), 2); P.stop();
});
test('what was put back up to be kept, and nothing saved on it: the next save goes on top, unasked', async () => {
  const C = cloud(T(1)); C.save(T(2), { id: 'sam', name: 'Sam' });
  const P = tab(C); P.edit(3); C.save(C.v[2]); C.kept.add(3);
  await P.s.push({}); assert.equal(P.asked.length, 0); assert.equal(X(C.v[C.head()]), 3); assert.deepEqual(inHistory(C), [1, 2]); P.stop();
});

test('a Save asked for that fails goes up at a later try as the version asked for, and says so once', async () => {
  const C = cloud(T(1), true), P = tab(C); await P.s.leaseStart(); P.edit(2); C.down = true;
  assert.equal(await P.s.push({ checkpoint: true }), false); assert.equal(P.link.byHand, true);
  C.down = false; await P.s.push({ quiet: true });
  assert.ok(C.kept.has(C.head()) && X(C.v[C.head()]) === 2); assert.deepEqual(P.toasts.filter(t => /Saved to the cloud now/.test(t)).length, 1);
  P.edit(3); await P.s.push({ quiet: true }); assert.ok(!C.kept.has(C.head())); assert.equal(P.toasts.filter(t => /now/.test(t)).length, 1); P.stop();
});
test('someone taken over from, with a change of their own, is told when a newer version is saved, once for each', async () => {
  const sam = { id: 'sam', name: 'Sam' }, C = cloud(T(1), true), P = tab(C); await P.s.leaseStart(); P.edit(2);
  C.lease = sam; await P.s.leaseRenew(); assert.equal(P.toasts.length, 0);
  C.save(T(5), sam); await P.s.leaseRenew(); await P.s.leaseRenew(); assert.equal(P.toasts.filter(t => /Sam saved a newer version/.test(t)).length, 1);
  C.save(T(6), sam); await P.s.leaseRenew(); assert.equal(P.toasts.length, 2); assert.equal(X(P.text), 2); P.stop();
});
test('signed out part way: said at once, and again at each change and Save, until signed in again', async () => {
  const C = cloud(T(1), true), P = tab(C); let who = 'me';
  Object.assign(P.app, { on: () => !!who, standing: () => (who ? '' : 'out'), signedOut: () => { who = null; }, lookAgain: async () => { if (!C.out) who = 'me'; return !!who; } });
  await P.s.leaseStart(); P.edit(2); C.out = true; await P.s.push({});
  assert.equal(P.said.at(-1), SIGNED_OUT); assert.deepEqual(P.toasts, [SIGNED_OUT]); assert.equal(P.link.dirty, true);
  P.said.push('-'); P.edit(3); assert.equal(P.said.at(-1), SIGNED_OUT); assert.equal(P.s.linkSays(P.link), SIGNED_OUT);
  const did = []; const save = () => barSave({ out: P.s.outAtSave, toCloud: () => !!who, cloud: () => did.push('cloud'), file: () => did.push('file') });
  await save(); assert.deepEqual(did, []); assert.equal(P.toasts.length, 2);
  C.out = false; await save(); assert.deepEqual(did, ['cloud']); P.stop();
});
test('a plan that has ended never says that it is about to save', () => {
  const C = cloud(), P = tab(C); P.app.standing = () => 'ended'; P.edit(2);
  assert.equal(P.said.at(-1), PLAN_ENDED); assert.equal(P.s.linkSays(P.link), PLAN_ENDED); P.stop();
});
test('a strength a panel writes in as it opens is no change', () => {
  const e = { type: 'source', x: 1 }, B = x => JSON.stringify({ elements: [x] });
  assert.equal(benchMark(B(e)), benchMark(B({ ...e, modk: 100, fmk: 1 }))); assert.notEqual(benchMark(B(e)), benchMark(B({ ...e, modk: 50 })));
});
test('told that something changed when nothing has: no version is made of it', async () => {
  const C = cloud(T(1), true), P = tab(C); await P.s.leaseStart();
  P.text = T(1, { view: { cx: 9 } }); P.s.edited(); assert.equal(await P.s.push({ keepalive: true }), true);
  assert.equal(C.puts.length, 0); assert.equal(P.link.dirty, false);
  P.name = 'Renamed'; P.s.edited(); await P.s.push({}); assert.equal(C.name, 'Renamed'); P.stop();
});
test('a bench left with nothing changed in it is not sent as it leaves', async () => {
  const C = cloud(T(1), true), P = tab(C); await P.s.leaseStart(); P.s.edited();
  await P.s.sendLeft(P.link, T(1, { view: { cx: 3 } }), 'B'); assert.equal(C.puts.length, 0); P.stop();
});
test('Save pressed twice, or as a failed one has just gone up: one version', async () => {
  const C = cloud(T(1), true), P = tab(C); await P.s.leaseStart(); P.edit(2);
  await P.s.push({ checkpoint: true }); assert.equal(await P.s.push({ checkpoint: true }), true); assert.equal(C.head(), 2);
  P.edit(3); await P.s.push({ checkpoint: true }); assert.equal(C.head(), 3); P.stop();
});
/* ---------- saved or not, in words; and when it saves by itself ---------- */
const says = (link, more = {}) => savedWords({ link, standing: '', busy: false, editing: '', offline: false, failed: '', name: 'B', ...more }).text;
test('the words of the bar\u2019s line, one for each way things can stand', () => {
  const at = Date.now(), hm = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), D = { dirty: true }, C = { dirty: false };
  assert.equal(says(null), 'In this browser only'); assert.equal(says(null, { unkept: 'room' }), 'Not saved');
  assert.equal(says(D), 'Not saved yet'); assert.equal(says(D, { busy: true }), 'Saving\u2026');
  assert.equal(says(C, { at }), 'Saved to the cloud ' + hm); assert.equal(says(C), 'Saved to the cloud');
  assert.match(says(C, { at: at - 3 * 864e5 }), /^Saved to the cloud \d+ \w+$/, 'another day\u2019s time is not said as today\u2019s');
  assert.equal(says(D, { offline: true }), 'Offline: kept in this browser'); assert.equal(says(C, { offline: true, at }), 'Saved to the cloud ' + hm);
  assert.equal(says(D, { standing: 'out' }), 'Signed out: kept in this browser'); assert.equal(says(D, { standing: 'ended' }), 'In this browser only');
  assert.equal(says(D, { viewer: true }), 'View only'); assert.equal(says(D, { editing: 'Sam' }), 'Sam is editing');
  assert.equal(savedWords({ link: null, name: 'B (version 2)' }).tip, 'A copy of version 2, in this browser: not in the cloud');
});
test('the saver\u2019s state gives those words as a save goes', async () => {
  const C = cloud(T(1), true), P = tab(C), now = () => savedWords({ ...P.s.state(), name: P.name }).text; await P.s.leaseStart();
  P.edit(2); assert.equal(now(), 'Not saved yet');
  const p = P.s.push({}); assert.equal(now(), 'Saving\u2026'); await p; assert.match(now(), /^Saved to the cloud \d\d:\d\d$/);
  P.edit(3); C.offline = true; await P.s.push({}); assert.equal(now(), 'Offline: kept in this browser');
  C.offline = false; await P.s.push({}); assert.match(now(), /^Saved to the cloud \d/); P.edit(4); C.lease = { id: 'sam', name: 'Sam' }; await P.s.leaseRenew(); assert.equal(now(), 'Sam is editing'); P.stop();
});
test('touched, and nothing in it different: nothing is said of it; a change not in place yet when it is told is still said, and saved', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const C = cloud(T(1), true), P = tab(C), now = () => savedWords({ ...P.s.state(), name: P.name }), go = async ms => { for (let i = 0; i < ms; i += 100) { t.mock.timers.tick(100); for (let k = 0; k < 20; k++) await Promise.resolve(); } };
  await P.s.leaseStart(); P.s.edited(); assert.match(now().text, /^Saved to the cloud/); assert.equal(now().brief, 'Saved'); await go(400); assert.match(now().text, /^Saved to the cloud/);
  P.s.edited(); const was = P.app.content; P.app.content = () => T(5); await go(400); assert.equal(now().text, 'Not saved yet'); assert.equal(now().brief, 'Not saved yet');
  await go(7000); assert.equal(C.puts.length, 1); P.app.content = was; P.stop();
});
test('saved by itself soon after the last change, at the longest time when they go on, and not while the app is at work', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  const C = cloud(T(1), true), P = tab(C), go = async ms => { for (let i = 0; i < ms; i += 500) { t.mock.timers.tick(500); for (let k = 0; k < 20; k++) await Promise.resolve(); } };
  await P.s.leaseStart(); P.edit(2); await go(4500); assert.equal(C.puts.length, 0); await go(1000); assert.equal(C.puts.length, 1);
  for (let i = 0; i < 28; i++) { P.edit(10 + i); await go(1000); } assert.equal(C.puts.length, 1, 'changes going on'); for (let i = 0; i < 3; i++) { P.edit(50 + i); await go(1000); } assert.equal(C.puts.length, 2);
  await go(6000); const n = C.puts.length; let busy = true; P.app.changing = () => busy; P.edit(70); await go(40000); assert.equal(C.puts.length, n); busy = false; await go(1000); assert.equal(C.puts.length, n + 1);
  // a document of over a million characters: at the longer time only
  P.text = T(80, { note: 'x'.repeat(1.1e6) }); P.s.edited(); await go(28000); assert.equal(C.puts.length, n + 1); await go(3000); assert.equal(C.puts.length, n + 2);
  P.stop();
});
