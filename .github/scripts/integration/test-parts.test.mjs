// JEKray's tests are shared out over CI's machines (jek/tools/jekray/test/ci-parts.mjs): the workflow runs every part, and
// the check that main's ruleset requires waits for all of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('CI runs every part, and "jekray" waits for them all', () => {
  const s = fs.readFileSync(new URL('../../workflows/tests.yml', import.meta.url), 'utf8'), jobs = s.split(/^ {2}(?=[\w-]+:\n)/m), parted = jobs.filter(j => j.includes('matrix.part'));
  assert.equal(parted.length, 3);
  for (const j of parted) {
    const list = JSON.parse(/part: (\[.*\])/.exec(j)[1]), n = +/matrix\.part \}\}\/(\d+)/.exec(j)[1];
    assert.deepEqual(list, Array.from({ length: n }, (_, i) => i + 1), j.split(':')[0]);
  }
  const all = jobs.map(j => j.split(':')[0]).filter(n => /^jekray-/.test(n)), last = jobs.find(j => j.startsWith('jekray:'));
  assert.deepEqual(/needs: \[(.*)\]/.exec(last)[1].split(', ').sort(), all.sort());
  assert.equal(/"((?:success ?)+)"/.exec(last)[1].split(' ').length, all.length);
});
