import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the site forwards short links and JEKsuite manages personal links', () => {
  const nf = readFileSync(new URL('../../../404.html', import.meta.url), 'utf8');
  const m = /var short = (\/.*\/)\.exec\(path\);/.exec(nf);
  assert.ok(m, 'the 404 page forwards /s/');
  const re = eval(m[1]);
  assert.ok(re.test('/s/ABCDEFGHJK') && re.test('/S/abcdefghjk/') && !re.test('/s/ABC') && !re.test('/s/ABCDEFGHJ1'));
  assert.match(nf, /\/jek\/tools\/jekray\.html#s=" \+ short\[1\]\.toUpperCase\(\)/);
  assert.match(nf, /var bench = \/\^\\\/R\\\//);
  // My links, on JEKsuite (which took over My files): the person's links, opened, copied and deleted there, with their personal workspace only
  const cl = readFileSync(new URL('../../../jek/tools/jeksuite/src/ui/home.js', import.meta.url), 'utf8');
  assert.match(cl, /P\.view === 'links' \? api\('\/v1\/me\/links'\)/);
  assert.match(cl, /team \? null : railBtn\('My links', 'link'/, 'on a phone');
  assert.match(cl, /railBtn\('Shared links', 'link', P\.view === 'links', \(\) => \{ if \(mine\) P\.ws = mine\.id; go\('links'\)\(\); \}\)/, 'elsewhere, from a team too, to the person\u2019s own');
  assert.match(cl, /api\('\/v1\/links\/' \+ l\.id, \{ method: 'DELETE' \}\)/);
});

test('the API reports remaining share links without monthly usage counters', () => {
  const api = readFileSync(new URL('../../../jek-api/src/tasters.js', import.meta.url), 'utf8');
  assert.match(api, /TASTERS = \{\}/, 'the API keeps no month\u2019s uses');
  assert.match(api, /left\.share = /, 'the API reports a free account\u2019s share links left');
});

test('a guided lab\'s link, /l/ then its id, is forwarded to JEKray, in either case and nothing else', () => {
  const nf = readFileSync(new URL('../../../404.html', import.meta.url), 'utf8');
  const m = /var lab = \/(.+)\/\.exec\(path\)/.exec(nf), re = new RegExp(m[1]);
  assert.equal(re.exec('/l/ABCDEFGHI2')[1], 'ABCDEFGHI2'); assert.equal(re.exec('/L/abcdefghi2/')[1], 'abcdefghi2');
  for (const x of ['/l/ABCDEFGHI', '/l/ABCDEFGHI1', '/l/ABCDEFGHI2/x', '/x/l/ABCDEFGHI2']) assert.equal(re.exec(x), null, x);
  assert.match(nf, /jekray\.html#lab=" \+ lab\[1\]\.toUpperCase\(\)/);
});
