#!/usr/bin/env node
/* One visit to JEKray by a simulated user (README.md):
     node run.mjs --brief michelson [--persona student] [--size 1400x900] [--out folder] [--model name] [--budget 20]
     node run.mjs --today          the brief, the person and the screen the date picks
   The user is a Claude started in an empty folder, with the screen's tools and nothing else: no files, no shell, no web,
   no CLAUDE.md. It is given the brief down to "## Judge"; what follows is for whoever goes through the visit. */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HERE, PAGE, REPO, missingTools } from './screen.mjs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2), val = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const PERSONAS = {
  student: 'You are a physics student. You know the optics from lectures but have never opened this program, and you read what is on the screen before you click.',
  expert: 'You are an experienced optical engineer who has used other optics software. You are in a hurry, expect the usual conventions (dragging, right click, ctrl+z, typing a value and pressing Return or Tab) and rarely read instructions.',
  ditherer: 'You are a careful but indecisive experimenter. You change your mind: you put parts in and take them out, use undo and redo often, try settings to see what they do and put them back, and check that things really went back to how they were.',
};
const SIZES = ['1400x900', '1920x1080', '1280x720'], briefs = readdirSync(join(HERE, 'briefs')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)).sort();
const day = Math.floor(Date.now() / 864e5), today = args.includes('--today');
const brief = val('--brief', today ? briefs[day % briefs.length] : null), persona = val('--persona', today ? Object.keys(PERSONAS)[Math.floor(day / briefs.length) % 3] : 'student'), size = val('--size', today ? SIZES[day % 3] : SIZES[0]);
if (!briefs.includes(brief) || !PERSONAS[persona]) { console.log(`--brief ${briefs.join(' | ')}\n--persona ${Object.keys(PERSONAS).join(' | ')}`); process.exit(1); }
const missing = missingTools(); if (missing.length) { console.log('missing: ' + missing.join(', ') + '\napt-get install -y xvfb xdotool openbox ffmpeg'); process.exit(1); }
const out = resolve(val('--out', join(tmpdir(), 'usersim', `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${brief}-${persona}`)));
if (existsSync(join(out, 'about.json'))) { console.log('there is a visit in ' + out + ' already'); process.exit(1); }
mkdirSync(join(out, 'sealed'), { recursive: true });
const whole = readFileSync(join(HERE, 'briefs', brief + '.md'), 'utf8'), task = whole.split(/^## Judge/m)[0].trim(), [W, H] = size.split('x');
let commit = ''; try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
writeFileSync(join(out, 'about.json'), JSON.stringify({ brief, persona, size, page: PAGE, commit, started: new Date().toISOString() }, null, 1));

const system = `${PERSONAS[persona]}

You are at a computer. Its screen is ${W} by ${H} pixels, measured from the top left corner. A browser is open at JEKray, an optics simulator. You see the screen only as pictures, and you act only with the mouse and the keyboard. Every action gives you the screen as it is afterwards.

This visit is also a test of the program, so honesty matters more than success:
- Work as the person above would. Start from an empty bench and place every part yourself: do not open an example, a tour or a ready-made bench, and do not write a script.
- Stay in the program. Do not use the browser's address bar or developer tools.
- When something goes wrong, surprises you or takes you several tries, call note at that moment, before finding a way round it. A label you misread or a control you could not find counts.
- Aim at the middle of things and check on the screen that each action did what you meant. If a click seems to have missed, zoom in and try once more before you call it a fault; say honestly when it may have been your own slip.
- Check the program's numbers against your own physics. Work out what you expect before you read the answer, and note any disagreement with both numbers.
- Never report a number you did not read on the screen.
- This computer has no graphics card, so a jerky 3D view is not worth a note. The documentation pages are not in this copy, and nobody is signed in.
- You have about 150 actions. Stop when the task is done, or when you are truly stuck, and call finish either way.`;
const conf = JSON.stringify({ mcpServers: { screen: { command: process.execPath, args: [join(HERE, 'mcp.mjs')], env: { OUT: out, SIZE: size, PAGE_PATH: PAGE } } } });
const cl = ['-p', task, '--system-prompt', system, '--tools', '', '--strict-mcp-config', '--mcp-config', conf, '--allowedTools', 'mcp__screen', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--max-budget-usd', val('--budget', '20')];
if (val('--model')) cl.push('--model', val('--model'));
console.log(`${brief}, ${persona}, ${size}: ${out}`);
const p = spawn('claude', cl, { cwd: mkdtempSync(join(tmpdir(), 'usersim-empty-')), stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, MCP_TIMEOUT: '60000' } });
const log = createWriteStream(join(out, 'sealed', 'transcript.jsonl')); let buf = '', end = null;
p.stdout.on('data', d => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; }
    // the pictures are kept as files already
    log.write(JSON.stringify(m, (k, v) => (k === 'data' && typeof v === 'string' && v.length > 5000 ? '(picture)' : v)) + '\n');
    if (m.type === 'result') end = m;
  }
});
await new Promise(r => p.on('close', r)); log.end();
const lines = f => { const g = join(out, 'sealed', f); return existsSync(g) ? readFileSync(g, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []; };
const notes = lines('notes.jsonl'), page = lines('page.jsonl').filter(x => !/^(film starts|end|refused)$/.test(x.kind) && !/:8787\//.test(x.url || '')), acts = lines('actions.jsonl'), acct = existsSync(join(out, 'account.json')) ? JSON.parse(readFileSync(join(out, 'account.json'), 'utf8')) : null;
const md = [`# ${brief}, ${persona}, ${size}, at ${commit}`, '', `${acts.length} actions, ${notes.length} notes. Built: ${acct ? acct.done : 'the visit did not finish'}.${end && end.is_error ? ' The user stopped: ' + (end.result || end.subtype) : ''}`, '', '## The result it read', '', acct ? acct.result : '-', '', '## What to judge it by', '', (whole.split(/^## Judge/m)[1] || '-').trim(), '', '## Its account', '', acct ? acct.account : '-', '', '## Its notes (not yet confirmed)', '',
  ...notes.flatMap((n, i) => [`${i + 1}. **${n.kind}** (${n.sure}), screen ${String(n.screen).padStart(3, '0')}. Tried: ${n.tried} Expected: ${n.expected} Saw: ${n.happened}`]), '', '## What the page said of itself (the user never saw this)', '', ...(page.length ? page.map(x => `- step ${x.step}, ${x.t} s, ${x.kind}: ${String(x.text ?? (x.ms ? x.ms + ' ms' : '')).split('\n')[0].slice(0, 300)}`) : ['- nothing'])].join('\n') + '\n';
writeFileSync(join(out, 'report.md'), md);
console.log(md); if (end && end.total_cost_usd) console.log(`cost: $${end.total_cost_usd.toFixed(2)}, ${Math.round(end.duration_ms / 60000)} min`);
process.exit(acct ? 0 : 1);
