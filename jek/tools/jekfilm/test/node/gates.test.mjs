// What a plan or an account opens in JEKfilm: each function starts with its gate (../shared/ui/pro.js says which work is a
// free account's: a coating put straight on its JEKray face is, as its .coat file is; keeping it in the cloud is not).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('putting a coating on its face and saving it to the cloud ask first', () => {
  const cloud = fs.readFileSync(new URL('../../src/io/cloud.js', import.meta.url), 'utf8');
  for (const [fn, why] of [['putOnFace', 'put the coating on its face'], ['saveToCloud', 'save to the cloud']]) {
    const at = cloud.indexOf('export async function ' + fn + '('); assert.ok(at >= 0, fn);
    const lines = cloud.slice(at).split('\n').slice(1).map(l => l.trim()), gate = lines.findIndex(l => l.startsWith("if (!designPro('" + why + "')) return"));
    assert.ok(gate >= 0 && lines.slice(0, gate).every(l => /^if \(!\w+\) return/.test(l)), fn + ' opens with its gate');
  }
});
test('the optimiser, the three searches and the tolerance run each ask before any work is started', () => {
  const src = fs.readFileSync(new URL('../../src/ui/designer.js', import.meta.url), 'utf8');
  for (const [fn, why, starts] of [['optimiseNow()', 'optimise a coating', "return workOn('optimise',"], ['searchNow(kind, opts)', 'optimise a coating', 'return workOn(kind,'], ['tolNow()', 'tolerance a coating', "const o = await workOn('tolerance',"]]) {
    const at = src.indexOf('export async function ' + fn + ' {'); assert.ok(at >= 0, fn);
    const lines = src.slice(at).split('\n').slice(1).map(l => l.trim()), gate = lines.indexOf("if (!designPro('" + why + "')) return null;");
    assert.ok(gate >= 0 && lines.slice(0, gate).every(l => /^if \(.*return null;( })?$/.test(l)), fn + ' opens with its gate');
    assert.ok(lines[gate + 1].startsWith(starts), fn + ' starts its work next: ' + lines[gate + 1]);
  }
  // the search from several starts goes the way of the others, and is marked as they are; Choose materials asks for the plan before it asks what to use
  assert.match(src, /const more = \(id, name, does, title\) => proMark\(.*, 'optimise a coating'\);\n/);
  assert.match(src, /const starts = more\('filmStarts',.*\);\n\s*starts\.addEventListener\('click', \(\) => pressWork\(starts, 'starts', \(\) => searchNow\('starts'\)\)\);/);
  const ask = src.slice(src.indexOf('function askMaterials() {')).split('\n').slice(1, 4).map(l => l.trim());
  assert.ok(ask[0].startsWith('//') && /^if \(.*\) \{ searchNow\('materials'\); return; \}$/.test(ask[1]) && ask[2] === "if (!designPro('optimise a coating')) return;", ask.join(' / '));
  assert.equal((src.match(/workOn\(/g) || []).length, 4, 'and nothing else starts any');
});
