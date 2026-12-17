// Every page of the site has front matter Jekyll can read. A value with ": " or " #" in it that is
// not quoted is not YAML; Jekyll then logs an error, skips the page, and its address is a 404 with
// nothing else to show for it (the scripting and coating design pages went that way once).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { releaseNotes } from '../../release-notes.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../../../..');
const files = execFileSync('git', ['ls-files', '*.md', '*.html'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

// a plain (unquoted, unflowed) scalar may not contain ": " or " #", and may not start with a reserved sign
const badPlain = (v) => v !== '' && !/^["'[{|>]/.test(v) && !/^[-?:,\[\]{}#&*!|>'"%@`]/.test(v) && (/: /.test(v) || / #/.test(v) || /:$/.test(v));

test('every page has front matter Jekyll can read', () => {
  const bad = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (!text.startsWith('---\n')) continue;
    const end = text.indexOf('\n---', 4);
    if (end < 0) { bad.push(`${f}: front matter never closes`); continue; }
    for (const line of text.slice(4, end).split('\n')) {
      const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
      if (m && badPlain(m[2].trim())) bad.push(`${f}: "${m[1]}" needs quoting: ${m[2].slice(0, 60)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('release notes keep the original JEKray links and a shortcut for every app', () => {
  const page = fs.readFileSync(path.join(ROOT, 'jek/docs/jekray/release-notes.md'), 'utf8');
  const ids = [...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate release anchor');
  for (const id of ['version-11', 'version-10', 'before-10', 'jekray', 'jekion', 'jekcad', 'jekfilm', 'jeksuite']) {
    assert.ok(ids.includes(id), 'missing #' + id);
  }
  for (const [, target] of page.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), 'broken link to #' + target);
  // A literal <id> in the JEKion notes swallowed the subsequent sections in Jekyll.
  assert.doesNotMatch(page, /<id>/);
});

test('each app shows its five newest entries and folds only its own older history', () => {
  const versions = [7, 6, 5, 4, 3, 2, 1].map(n => ['0.' + n, n + ' Jan 2027', ['Change']]);
  const releases = { JEKcad: versions, JEKion: versions.slice(0, 6), JEKray: versions.slice(0, 5) };
  const milestones = { JEKfilm: versions.map(([v, date]) => [date, 'Milestone ' + v]) };
  const page = releaseNotes({ releases, milestones });
  const section = app => page.split('<section aria-labelledby="' + app + '">')[1].split('</section>')[0];
  for (const app of ['jekcad', 'jekion']) {
    const [latest, older] = section(app).split('<details class="dx-history">');
    assert.deepEqual([...latest.matchAll(/<h3 id="([^"]+)"/g)].map(m => m[1]),
      [7, 6, 5, 4, 3].map(n => app + '-0-' + n));
    assert.ok(older.includes('See more…') && older.includes(app + '-0-2'));
  }
  assert.doesNotMatch(section('jekray'), /dx-history/);
  const [latest, older] = section('jekfilm').split('<details class="dx-history">');
  assert.equal(latest.match(/<li>/g).length, 5);
  assert.equal(older.match(/<li>/g).length, 2);
  assert.doesNotMatch(page, /type="search"/);
});

test('a new version updates the app link, keeps the previous anchor and retains every change', () => {
  const items = Array.from({ length: 21 }, (_, i) => 'Entry ' + i);
  const releases = { JEKcad: [['0.13.0', '4 Jan 2027', items], ['0.12.0', '23 Nov 2026', ['Previous']]] };
  const page = releaseNotes({ releases });
  assert.match(page, /JEKcad<span>v0\.13\.0<\/span>/);
  assert.match(page, /4 January 2027/);
  assert.match(page, /id="jekcad-0-13-0"[\s\S]+id="jekcad-0-12-0"/);
  assert.match(page, /Earlier changes/);
  assert.deepEqual([...page.matchAll(/<li>(.*?)<\/li>/g)].map(m => m[1]), [...items, 'Previous']);
});

test('an app can start numbering releases without losing its earlier milestones', () => {
  const page = releaseNotes({
    releases: { JEKfilm: [['1.0', '3 Feb 2027', ['First release']]] },
    milestones: { JEKfilm: [['29 Dec 2026', 'Earlier milestone']] },
  });
  assert.equal(page.match(/id="jekfilm"/g).length, 1);
  assert.match(page, /JEKfilm<span>v1\.0<\/span>/);
  assert.match(page, /First release[\s\S]+29 December 2026[\s\S]+Earlier milestone/);
});

test('release generation rejects ambiguous or incomplete history', () => {
  const make = (...rows) => releaseNotes({ releases: { JEKray: rows } });
  const first = ['1.0', '28 September 2026', ['First']];
  assert.throws(() => make(first, first), /duplicate version/);
  assert.throws(() => make(first, ['1.1', '12 Oct 2026', ['Later']]), /newest/);
  assert.throws(() => make(['1.1', '29 Feb 2027', ['Later']]), /Invalid release date/);
  assert.throws(() => make(['1.1', '12 Oct 2026', []]), /missing changes/);
});

// The nav's Menu button (phones), Sign in and the cart's count are put in by cart.js and account.js: a page with the
// nav but not them has no menu at all on a phone (three app pages went out that way once).
test('every page with the site nav loads the scripts that make its Menu, Sign in and cart', () => {
  const bad = [];
  for (const f of files) {
    if (f.startsWith('_includes/') || !f.endsWith('.html')) continue;
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (!text.includes('{% include site-nav.html %}')) continue;
    for (const js of ['cart.js', 'account.js']) if (!text.includes(`/jek/assets/js/${js}`)) bad.push(`${f}: no ${js}`);
  }
  assert.deepEqual(bad, []);
});
