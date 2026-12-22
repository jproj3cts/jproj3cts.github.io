import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { USAGE_CLICKS as ray } from '../../../jek/tools/jekray/src/io/usage-clicks.js';
import { USAGE_CLICKS as film } from '../../../jek/tools/jekfilm/src/io/usage-clicks.js';
import { USAGE_CLICKS as cad } from '../../../jek/tools/jekcad/src/io/usage-clicks.js';
import { USAGE_CLICKS as ion } from '../../../jek/tools/jekion/src/io/usage-clicks.js';
import { STEPS, funnel } from '../../../jek-api/scripts/usage.mjs';

const here = fileURLToPath(new URL('.', import.meta.url)), src = join(here, '../../../jek/tools/jekray/src'), api = join(here, '../../../jek-api/src/usage.js');
const sources = JSON.parse(readFileSync(join(src, '../order.json'), 'utf8')).map(f => join(src, f));

test('each app reports only its own buttons and the API accepts their events', () => {
  const allowed = new Set([...readFileSync(api, 'utf8').match(/EVENTS = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/'([a-z]+)'/g)].map(m => m[1]));
  const used = new Set();
  for (const f of sources) for (const m of readFileSync(f, 'utf8').matchAll(/\btrack\('([a-z]+)'/g)) used.add(m[1]);
  for (const [app, clicks] of Object.entries({ jekray: ray, jekfilm: film, jekcad: cad, jekion: ion })) {
    const page = readFileSync(join(src, '../../', app, 'page.html'), 'utf8');
    for (const [id, [event]] of Object.entries(clicks)) {
      if (app !== 'jekray') assert.ok(page.includes(`id="${id}"`), app + ' ' + id);
      used.add(event);
    }
  }
  for (const e of used) assert.ok(allowed.has(e), `the API does not take '${e}'`);
  assert.ok(used.size >= 20);
});

test('every prompt is counted as <where>.<answer>, a token the API takes, under a where the report names', () => {
  const token = new RegExp(readFileSync(join(here, '../../../jek-api/src/usage.js'), 'utf8').match(/const TOKEN = \/(.+)\/i;/)[1], 'i');
  const names = readFileSync(join(here, '../../../jek-api/scripts/usage.mjs'), 'utf8').match(/PROMPT_NAMES = \{([^}]*)\}/)[1];
  const known = new Set([...names.matchAll(/(\w+):/g)].map(m => m[1]));
  const wheres = new Set(), props = [];
  for (const f of sources) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/track\('prompt', '([^']+)'\)/g)) props.push(m[1]);
    for (const m of s.matchAll(/(?:signInRow|nudgeCard)\((?:'[a-zA-Z]+', )?'([a-z]+)'/g)) wheres.add(m[1]);
    for (const m of s.matchAll(/track\('prompt', '([a-z]+)\.' \+/g)) wheres.add(m[1]);
  }
  for (const p of props) { assert.match(p, token, p); assert.match(p, /^[a-z]+\.[a-z]+$/, p); wheres.add(p.split('.')[0]); }
  assert.ok(props.length >= 12);
  for (const w of ['share', 'save', 'return', 'shared', 'tour', 'menu', 'export']) assert.ok(wheres.has(w), w + ' is not counted');
  for (const w of wheres) assert.ok(known.has(w), 'the usage report does not name the prompt ' + w);
});

test('every step counted against a source is a column of By source, the funnel steps among them', () => {
  const used = new Set();
  for (const f of sources) for (const m of readFileSync(f, 'utf8').matchAll(/\bgoal\('([a-z-]+)'\)/g)) used.add(m[1]);
  for (const k of ['landing', 'edit', 'ask', 'ask-yes', 'account']) assert.ok(used.has(k), k + ' is not counted');
  for (const k of used) { assert.ok(STEPS.includes(k), 'the report has no column for ' + k); assert.match('ig-michelson-post-2024.' + k, /^[a-z0-9][a-z0-9_.+-]{0,39}$/); }
  const rows = funnel({ events: [{ event: 'from', prop: 'ig-bio', n: 10 }, { event: 'goal', prop: 'ig-bio.landing', n: 9 }, { event: 'goal', prop: 'ig-bio.landing-open', n: 4 }, { event: 'goal', prop: 'ig-bio.ask-yes', n: 1 }] });
  assert.deepEqual([rows[0].visits, rows[0].steps.landing, rows[0].steps['landing-open'], rows[0].steps['ask-yes']], [10, 9, 4, 1]);
});

test('the API accepts the early script and return-visit events', () => {
  const api = readFileSync(join(here, '../../../jek-api/src/usage.js'), 'utf8');
  for (const e of ['load', 'funnel', 'cohort', 'back']) assert.match(api, new RegExp(`'${e}'`));
});
