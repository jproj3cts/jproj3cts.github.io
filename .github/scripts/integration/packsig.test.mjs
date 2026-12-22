// Signed part packs (core/packsig.js): the canonical form and hash, the same as the API's; signatures checked
// with the test key (valid, changed, forged, another key's); which key a host may check with; whether a pack
// may be installed (a module only verified and not revoked, an id kept to its maker); and how each standing reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PACK_PUBLIC_KEY, PACK_TEST_KEY, packCanon, packDecide, packHashOf, packKeyFor, packSigMessage, packTrustHelp, packTrustLabel, packVerify } from '../../../jek/tools/jekray/src/core/packsig.js';
import * as API from '../../../jek-api/src/packsig.js';

// the test key's private half is kept in the API's test config alone; read from there
const cfg = readFileSync(new URL('../../../jek-api/vitest.config.js', import.meta.url), 'utf8');
const TEST_PRIVATE = cfg.match(/PACK_SIGNING_KEY: '([A-Za-z0-9+/=]+)'/)[1];
const keyOf = async pkcs8 => API.signingKey({ PACK_SIGNING_KEY: pkcs8 });
const pack = (o = {}) => ({ format: 'jekpack', version: 1, id: 'ada.lenses', name: 'Ada’s lenses', author: 'Ada', packVersion: '1', parts: [{ name: 'L', elements: [{ type: 'lens', x: 0, y: 0, surfaces: [{ R: 41 }, { R: -41 }] }] }], ...o });
const ADA = { kind: 'person', id: 'a'.repeat(32), name: 'Ada Lovelace' };
async function signed(p, by = ADA, pkcs8 = TEST_PRIVATE) {
  const key = await keyOf(pkcs8), q = JSON.parse(JSON.stringify(p));
  const sig = { alg: 'Ed25519', v: 1, id: q.id, hash: await API.packHash(q), by, at: Date.UTC(2026, 9, 22) };
  sig.s = await API.signWith(key, sig);
  return Object.assign(q, { sig });
}

test('the canonical form: keys sorted at every depth, no whitespace, the same as the API’s', async () => {
  assert.equal(packCanon({ b: 1, a: [3, { d: null, c: 'x' }], e: undefined }), '{"a":[3,{"c":"x","d":null}],"b":1}');
  assert.equal(packCanon([undefined, 1.5e-7, 'é\n']), '[null,1.5e-7,"é\\n"]');
  const odd = JSON.parse('{"__proto__": {"x": 1}, "constructor": 2, "z": [true, false]}');
  assert.equal(packCanon(odd), '{"__proto__":{"x":1},"constructor":2,"z":[true,false]}');
  const objs = [pack(), pack({ glasses: [{ glass: 'G', table: { wl: [0.4, 0.6], n: [1.7, 1.69] } }], description: 'µ “quotes”  ' }), odd, { n: [0.1 + 0.2, -0, 1e21, 5e-324] }];
  for (const o of objs) {
    assert.equal(packCanon(o), API.canon(o));
    assert.equal(await packHashOf(o), await API.packHash(o));
  }
  // the hash leaves out the sig, and the order the keys were written in
  const p = pack();
  const reordered = Object.fromEntries(Object.entries(p).reverse());
  assert.equal(await packHashOf(reordered), await packHashOf(p));
  assert.equal(await packHashOf({ ...p, sig: { anything: 1 } }), await packHashOf(p));
  assert.notEqual(await packHashOf({ ...p, name: 'Other' }), await packHashOf(p));
  // the message signed: v, id, hash, by and at, in that canonical order
  assert.equal(new TextDecoder().decode(packSigMessage({ at: 5, by: { name: 'A', kind: 'person', id: 'x' }, hash: 'h', id: 'i', v: 1, s: 'zzz', alg: 'Ed25519' })),
    '{"at":5,"by":{"id":"x","kind":"person","name":"A"},"hash":"h","id":"i","v":1}');
});

test('a signature checks with the key it was made with, and fails once anything in it or the pack changes', async () => {
  const K = PACK_TEST_KEY;
  const ok = await signed(pack());
  assert.deepEqual(await packVerify(ok, K), { state: 'verified', by: ADA, hash: await packHashOf(pack()) });
  assert.equal((await packVerify(pack(), K)).state, 'unsigned');
  // edited after it was signed: a part's radius, a glass added, the author
  for (const edit of [p => { p.parts[0].elements[0].surfaces[0].R = 40; }, p => { p.glasses = [{ glass: 'X', nd: 1.5, vd: 60 }]; }, p => { p.author = 'Eve'; }]) {
    const p = JSON.parse(JSON.stringify(ok)); edit(p);
    const v = await packVerify(p, K);
    assert.equal(v.state, 'changed');
    assert.deepEqual(v.by, ADA, 'who it says signed it is still told');
  }
  // the signature itself altered: another name, another time, another id, another hash, junk
  const alt = f => { const p = JSON.parse(JSON.stringify(ok)); f(p.sig, p); return p; };
  assert.equal((await packVerify(alt(s => { s.by.name = 'Eve'; }), K)).state, 'bad');
  assert.equal((await packVerify(alt(s => { s.at += 1; }), K)).state, 'bad');
  assert.equal((await packVerify(alt((s, p) => { s.id = 'eve.lenses'; p.id = 'eve.lenses'; s.hash = 'x'; }), K)).state, 'bad');
  assert.equal((await packVerify(alt((s, p) => { p.id = 'eve.lenses'; }), K)).state, 'changed', 'its id changed by hand');
  assert.equal((await packVerify(alt(s => { s.id = 'eve.lenses'; }), K)).state, 'bad', 'the signature’s id changed');
  assert.equal((await packVerify(alt(s => { s.s = s.s.slice(0, -4) + 'AAAA'; }), K)).state, 'bad');
  for (const junk of [null, 'sig', [], { alg: 'RSA' }, { ...ok.sig, v: 2 }, { ...ok.sig, by: { kind: 'robot', id: 'x', name: 'y' } }]) assert.equal((await packVerify({ ...pack(), sig: junk }, K)).state, 'bad');
  // a pack signed with someone else's key (not ours): not verified
  const other = Buffer.from(await crypto.subtle.exportKey('pkcs8', (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign'])).privateKey)).toString('base64');
  assert.equal((await packVerify(await signed(pack(), ADA, other), K)).state, 'bad');
  // a signature moved onto another pack
  const moved = { ...pack({ name: 'Eve’s' }), sig: ok.sig };
  assert.equal((await packVerify(moved, K)).state, 'changed');
  // no key to check with on this page
  assert.equal((await packVerify(ok, null)).state, 'nokey');
  // an organisation, with its domain
  const ORG = { kind: 'org', id: 'b'.repeat(32), name: 'Acme Optics', domain: 'acme.com' };
  assert.deepEqual((await packVerify(await signed(pack(), ORG), K)).by, ORG);
});

test('a pack the API signs checks here (its canon and message are the page’s)', async () => {
  const key = await keyOf(TEST_PRIVATE);
  assert.equal(key.publicKey, PACK_TEST_KEY, 'the test config’s key is the one the page carries as its test key');
  const p = pack({ version: 2, code: 'jek.plate("x", {});', id: 'ada.mod' });
  const sig = { alg: 'Ed25519', v: 1, id: p.id, hash: await API.packHash(p), by: ADA, at: 1 };
  sig.s = await API.signWith(key, sig);
  assert.equal((await packVerify({ ...p, sig }, PACK_TEST_KEY)).state, 'verified');
  assert.equal(await API.verifyWith(key, sig), true);
  assert.equal(await API.verifyWith(key, { ...sig, id: 'eve.mod' }), false);
});
