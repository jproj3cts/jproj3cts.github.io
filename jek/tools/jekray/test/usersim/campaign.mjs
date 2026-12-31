#!/usr/bin/env node
/* Visits side by side:  node campaign.mjs --out <folder> --api <api.mjs's folder> [--at 3] [--model name] A1N C1S D1 …
   (a task and who does it; no letter: everyone the syllabus names; /3: the page's processor three times slower; @1366x768: that size). Serves USERSIM_SITE, a frozen copy of the repository.
   A visit whose folder is there already is not made again. Stops handing out visits when the plan's allowance runs low (USERSIM_WEEK: the week's share
   to stop at, 0.8 unless its owner has agreed to more). */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { HERE } from './screen.mjs';
import { TASKS } from './tasks.mjs';
const a = process.argv.slice(2), val = (n, d) => { const i = a.indexOf(n); return i < 0 ? d : a.splice(i, 2)[1]; };
const out = val('--out'), api = val('--api'), at = +val('--at', 3), model = val('--model');
const jobs = a.flatMap(x => { const [, id, w] = /^([A-Z]\d+)([NSEDPQ]*)/.exec(x), slow = /\/(\d+)/.exec(x), size = /@(\d+x\d+)/.exec(x); return [...(w || TASKS[id].who)].map(k => [id, k, slow ? slow[1] : '', size ? size[1] : '']); });
const kids = new Set();
let n = Math.floor(Date.now() / 6e4) % 80, low = false;
async function worker(k) {
  await new Promise(r => setTimeout(r, k * 7000));
  while (jobs.length && !low) {
    const [id, w, slow, size] = jobs.shift(), dir = join(out, id + w);
    if (existsSync(join(dir, 'account.json'))) continue;
    rmSync(dir, { recursive: true, force: true });
    await new Promise(r => { const p = spawn(process.execPath, [join(HERE, 'run.mjs'), ...(size ? ['--size', size] : []), '--task', id, '--who', w, '--person', String(n++), ...(api ? ['--api', api] : []), '--out', dir, '--quiet', ...(model ? ['--model', model] : [])], { stdio: 'inherit', detached: true, env: { ...process.env, ...(slow ? { USERSIM_SLOW: slow } : {}) } }); kids.add(p); p.on('close', () => { kids.delete(p); r(); }); });
    try {
      const l = readFileSync(join(dir, 'sealed', 'transcript.jsonl'), 'utf8').split('\n').filter(x => x.includes('"rate_limit_event"')).pop(), win = JSON.parse(l).rate_limit_info.unifiedWindows;
      console.log(`  allowance used: five hours ${Math.round(win.five_hour.utilization * 100)}%, week ${Math.round(win.seven_day.utilization * 100)}%`);
      if (win.five_hour.utilization > 0.9 || win.seven_day.utilization > (+process.env.USERSIM_WEEK || 0.8)) { low = true; console.log('  allowance low: no more visits are started'); }
    } catch { /* not told */ }
  }
}
// the accounts API, for as long as the visits last (one that answers already is used and left)
const up = () => fetch('http://localhost:8787/v1/me').then(() => true, () => false);
let served = null;
if (api && !await up()) {
  served = spawn(process.execPath, [join(HERE, 'api.mjs'), '--dir', api], { stdio: 'ignore' });
  for (let i = 0; i < 90 && !await up(); i++) await new Promise(r => setTimeout(r, 1000));
  if (!await up()) { served.kill(); console.log('the accounts API did not start: no visits made'); process.exit(1); }
}
// (visits stop with the campaign)
const end = () => { for (const p of kids) try { process.kill(-p.pid); } catch { /* ended */ } if (served) served.kill(); };
for (const q of ['SIGTERM', 'SIGINT']) process.on(q, () => { end(); process.exit(1); });
await Promise.all(Array.from({ length: at }, (_, k) => worker(k)));
if (served) served.kill();
if (jobs.length) console.log('not made: ' + jobs.map(j => j[0] + j[1]).join(' '));
