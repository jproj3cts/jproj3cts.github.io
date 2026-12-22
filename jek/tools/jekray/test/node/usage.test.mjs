// The site integration suite also checks the API event list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { USAGE_CLICKS } from '../../src/io/usage-clicks.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), src = join(here, '../../src');
test('every button counted is on the page', () => {
  const page = readFileSync(join(here, '../../page.html'), 'utf8');
  const picker = readFileSync(join(src, 'ui/picker.js'), 'utf8');
  for (const id of Object.keys(USAGE_CLICKS)) {
    assert.ok(page.includes(`id="${id}"`) || picker.includes(`id: '${id}'`), id);
  }
  assert.deepEqual(USAGE_CLICKS.btnExportVideo, ['video', 'dialog']);
});

test('the counts go without credentials, as plain text, and not from an embed, the tests or a browser that says no', () => {
  const u = readFileSync(join(here, '../../../shared/io/usage.js'), 'utf8');
  assert.match(u, /credentials: 'omit'/);
  assert.match(u, /'Content-Type': 'text\/plain'/);
  assert.match(u, /const usageOn = \(\) => !TEST_MODE && !EMBED && !usageBrowserSaysNo\(\) && !usageOff\(\);/);
  assert.match(u, /globalPrivacyControl === true/);
  assert.match(u, /doNotTrack === '1'/);
  assert.doesNotMatch(u, /document\.cookie|crypto\.randomUUID|getRandomValues/);
});

test('people are counted without an id: a browser marks only the first visit of its day, week and month, and its first ever', async () => {
  const { visitorMarks } = await import('../../../shared/core/src-tag.js');
  const t = Date.parse('2026-10-26T10:00:00Z'), a = visitorMarks(t, null);
  assert.deepEqual(a.marks, ['new', 'day', 'week', 'month']);
  assert.deepEqual(a.seen, { d: '2026-10-26', w: '2026-W44', m: '2026-10' });
  assert.deepEqual(visitorMarks(t + 3600e3, a.seen).marks, [], 'again the same day: nothing');
  assert.deepEqual(visitorMarks(Date.parse('2026-10-27T09:00:00Z'), a.seen).marks, ['day'], 'the next day, same week and month');
  assert.deepEqual(visitorMarks(Date.parse('2026-11-02T09:00:00Z'), a.seen).marks, ['day', 'week', 'month']);
  assert.equal(visitorMarks(Date.parse('2027-01-01T00:00:00Z'), null).seen.w, '2026-W53');
  // what is kept and sent holds no id: dates only
  assert.deepEqual(Object.keys(a.seen).sort(), ['d', 'm', 'w']);
});
