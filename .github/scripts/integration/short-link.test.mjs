/* jeksys.net/jekray, the short link for the Instagram bio (jekray/index.html at the site's root): where it sends a
   visit, that it keeps the tag the usage counts read, and that it is a page search engines pass over for the app. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { srcTag, fromIgTag } from '../../../jek/tools/shared/core/src-tag.js';

const PAGE = fs.readFileSync(new URL('../../../jekray/index.html', import.meta.url), 'utf8');
const src = /function jekTarget[\s\S]*?\n}\n/.exec(PAGE)[0];
const jekTarget = new Function(src + 'return jekTarget;')();

test('the short link goes on to the app tagged ig-bio, with any other query and # part passed on', () => {
  assert.equal(jekTarget('', ''), '/jek/tools/jekray.html?src=ig-bio');
  assert.equal(jekTarget('?', ''), '/jek/tools/jekray.html?src=ig-bio');
  assert.equal(jekTarget('?demo=michelson', '#tour=focus'), '/jek/tools/jekray.html?src=ig-bio&demo=michelson#tour=focus');
  assert.equal(jekTarget('', '#s=ABCD'), '/jek/tools/jekray.html?src=ig-bio#s=ABCD');
  assert.equal(jekTarget('?a=1&b=2', ''), '/jek/tools/jekray.html?src=ig-bio&a=1&b=2');
});

test('a src of the link\'s own is passed through in place of ig-bio; an empty one is not a tag', () => {
  assert.equal(jekTarget('?src=ig-michelson', ''), '/jek/tools/jekray.html?src=ig-michelson');
  assert.equal(jekTarget('?x=1&src=li-post', '#p'), '/jek/tools/jekray.html?x=1&src=li-post#p');
  assert.equal(jekTarget('?src=&x=1', ''), '/jek/tools/jekray.html?src=ig-bio&x=1');
  assert.equal(jekTarget('?src', ''), '/jek/tools/jekray.html?src=ig-bio');
});

test('JEKray counts the visit it lands as ig-bio, an Instagram visit', () => {
  const to = new URL(jekTarget('', ''), 'https://jeksys.net');
  assert.equal(srcTag(to.search, 'https://l.instagram.com/'), 'ig-bio');
  assert.equal(fromIgTag(srcTag(to.search, '')), true);
});

test('the page replaces itself (not a step on Back), has a no-JavaScript fallback, and leaves the indexing to the app', () => {
  assert.match(PAGE, /location\.replace\(jekTarget\(location\.search, location\.hash\)\)/);
  assert.match(PAGE, /<noscript><meta http-equiv="refresh" content="0; url=\/jek\/tools\/jekray\.html\?src=ig-bio"><\/noscript>/);
  assert.match(PAGE, /<meta name="robots" content="noindex">/);
  assert.match(PAGE, /<link rel="canonical" href="https:\/\/jeksys\.net\/jek\/tools\/jekray\.html">/);
  assert.doesNotMatch(PAGE, /^---/);          // no front matter: Jekyll copies it as it is
});
