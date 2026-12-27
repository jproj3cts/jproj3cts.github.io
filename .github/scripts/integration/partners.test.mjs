// The partner programme across the site and the API: the short link reaches the API, the page and terms say what the
// API does, and the built apps carry the visit's partner to the checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const toml = read('jek-api/wrangler.toml'), api = read('jek-api/src/partners.js'), terms = read('jek/partner-terms.html');
const setting = (k) => toml.match(new RegExp(`^${k} = "([^"]*)"`, 'm'))[1];

test('jeksys.net/r/… goes to the API, and Jekyll publishes the rule', () => {
  assert.match(read('_redirects'), new RegExp(`^/r/\\* ${setting('API_URL').replaceAll('.', '\\.')}/r/:splat 302$`, 'm'));
  assert.match(read('_config.yml'), /^include:\n(?:  - .*\n)*  - _redirects\b/m);
  assert.match(read('jek-api/src/index.js'), /'\/r\/:handle\/:post'/);
});

test('the terms match the settings', () => {
  assert.ok(terms.includes(`Each payment waits ${setting('PARTNER_HOLD_DAYS')} days`));
  assert.ok(terms.includes(`&pound;${Number(setting('PARTNER_MIN_PAYOUT')) / 100} or more`));
  assert.equal(terms.match(/Version ([\d.]+),/)[1], api.match(/TERMS_VERSION = '([\d.]+)'/)[1]);
});

test('the page takes who pays from the API', () => {
  assert.match(setting('PARTNER_PAYOUTS'), /^(hand|stripe)$/);
  assert.ok(read('jek/partners.html').includes('n.by === "hand"'));
});

test('every app that sells a plan carries the partner to the checkout', () => {
  for (const app of ['jekray', 'jekion', 'jeksuite', 'jekfilm', 'jekcad']) assert.ok(read(`jek/tools/${app}.html`).includes('/v1/me/referral'), app);
});

test('the page asks for nothing the API does not have', () => {
  const index = read('jek-api/src/index.js');
  for (const [, p] of read('jek/partners.html').matchAll(/A\.api\("(\/v1\/[^"?]+)/g)) assert.ok(index.includes(`'${p}'`), p);
});
