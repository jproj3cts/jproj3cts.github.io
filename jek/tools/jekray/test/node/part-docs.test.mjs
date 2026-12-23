/* Help › About the selected part: every part's docs page is one that is there, the one that says it is that part's, and
   what the part is reads as words to a person, not as fields of a file (US-119). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { engine } from '../../headless.mjs';

await engine();
const { partDocs } = await import('../../src/core/part-docs.js');
const { PARTS } = await import('../../src/parts/registry.js');
const DOCS = path.resolve(import.meta.dirname, '../../../../docs/jekray'), ROOT = path.resolve(DOCS, '../../..');
const pages = new Map();
for (const f of fs.readdirSync(DOCS, { recursive: true })) if (f.endsWith('.md')) {
  const s = fs.readFileSync(path.join(DOCS, f), 'utf8').split('\n---')[0], url = (/^permalink: (\S+)/m.exec(s) || [])[1];
  if (url) pages.set(url, { type: (/type: (\w+)/.exec(s) || [])[1], kind: (/kind: (\w+)/.exec(s) || [])[1] });
}
test('every part has its own page', () => {
  const T = JSON.parse(fs.readFileSync(path.join(ROOT, '_data/jekray_params.json'), 'utf8'));
  const all = [...Object.keys(T.free).map(type => ({ type })), ...Object.keys(T.fibre).map(kind => ({ type: 'fcomp', kind })), ...Object.keys(T.elec).map(kind => ({ type: 'elec', kind })), ...Object.keys(T.pic).map(kind => ({ type: 'pic', kind }))];
  for (const el of all) {
    const url = partDocs(el); if (el.type === 'draw') { assert.equal(url, ''); continue; }
    const p = pages.get(url), n = [el.type, el.kind, url].join(' ');
    assert.ok(p, n + ' is not a page of the docs'); assert.equal(p.type, el.type, n); assert.equal(p.kind, el.kind, n);
  }
  assert.ok(pages.has(partDocs({ type: 'source', lamp: true }))); assert.ok(pages.has(partDocs({ type: 'detector', qpd: true })));
  assert.equal(partDocs({ type: 'mirror', mod: 'x' }), '');
});
test('what a part is has no field of a file in it', () => {
  for (const [t, p] of Object.entries(PARTS)) if (p.guide) assert.doesNotMatch(p.guide.what, /"|: true|reflect[SP]?\b [<%]/, t);
});
