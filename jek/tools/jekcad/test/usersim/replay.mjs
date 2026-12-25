#!/usr/bin/env node
/* A visit's actions done again in a fresh browser, to see whether what was noted happens again:
     node replay.mjs <run folder> [--to 41] [--out folder] [--pace real] [--api folder]
   Pauses are cut to 1.5 s unless --pace real. The screens go in <run>/replay/screens, numbered as the visit's are, so
   the two can be laid side by side. (A step that did not land the first time does not land again: the visit is played
   as it was, so a finding that depends on the page's timing may need --pace real.) A visit that was signed in needs --api, the folder api.mjs runs from: it is played as another
   person on the same plan. Its files come from tasks.mjs. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openScreen } from './screen.mjs';
import { TASKS } from './tasks.mjs';
const args = process.argv.slice(2), val = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const dir = resolve(args[0] || '.'), out = resolve(val('--out', join(dir, 'replay'))), to = +val('--to', Infinity), real = val('--pace') === 'real';
const about = JSON.parse(readFileSync(join(dir, 'about.json'), 'utf8'));
const list = readFileSync(join(dir, 'sealed', 'actions.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(a => a.step <= to);
const plan = about.account && about.account !== 'none' ? about.account : '';
if (plan && !val('--api')) { console.log(`this visit was signed in (${plan}): give --api <folder>`); process.exit(1); }
const people = plan ? JSON.parse(readFileSync(join(val('--api'), 'people.json'), 'utf8')).filter(p => p.plan === plan) : [];
const s = await openScreen({ out, size: about.size, path: about.page, token: people.length ? people[people.length - 1 - Math.floor(Math.random() * 20)].token : '', files: TASKS[about.brief]?.files || [] });
const t0 = Date.now(), first = list[0]?.t || 0; let gone = 0;
try {
  for (const [i, a] of list.entries()) {
    const gap = i ? a.t - list[i - 1].t : 0;
    gone = real ? a.t - first : 0;
    const ms = real ? gone * 1000 - (Date.now() - t0) : Math.min(1500, gap * 1000 - 1500);
    if (ms > 0) await new Promise(r => setTimeout(r, ms));
    await s.act(a.name, a.args).catch(e => console.log(`step ${a.step}: ${e.message}`));
  }
} finally { await s.close(); }
console.log(`${list.length} steps played again: ${out}`);
