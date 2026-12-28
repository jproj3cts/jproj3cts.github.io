#!/usr/bin/env node
/* One visit to the Coating designer by a simulated user (README.md):
     node run.mjs --task C1 --who S [--api <api.mjs's folder>] [--size 1366x768] [--out folder] [--model name]
   The user is a Claude started in an empty folder, with the screen's tools and nothing else: no files, no shell, no web,
   no CLAUDE.md. It is given the task; the judge's words are for whoever goes through the visit. */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HERE, PAGE, REPO, missingTools } from './screen.mjs';
import { TASKS } from './tasks.mjs';
import { claim, cloudDiff, cloudOf } from './people.mjs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2), val = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const PERSONAS = {
  student: 'You are an optics student in your third year. You know reflection, interference, quarter waves and Brewster’s angle from lectures, and have never designed a coating or ordered one. You read what is on the screen before you click.',
  physicist: 'You are a laser physicist in a university lab. You buy coated optics often and know what you need (wavelength, angle, polarisation, reflectance), and have used a thin-film program once, years ago. You distrust a number until you see why it should be so.',
  engineer: 'You are an optical engineer who has used thin-film programs such as TFCalc and Essential Macleod for years. You are in a hurry, expect the usual conventions and the usual terms, and rarely read instructions. What you send to the coater must be right.',
  ditherer: 'You are a careful but indecisive optics technician. You change your mind, try a thing and take it back, use undo often, and want to be sure that nothing you did has been lost or changed behind your back.',
};
const SIZES = ['1366x768', '1920x1080', '1366x768', '1280x720'];
const brief = val('--task'), T = TASKS[brief], who = val('--who', T && T.who[0]), persona = { S: 'student', P: 'physicist', E: 'engineer', D: 'ditherer' }[who];
if (!T || !persona) { console.log('--task ' + Object.keys(TASKS).join(' | ') + '\n--who S | P | E | D'); process.exit(1); }
const size = val('--size', T.size || SIZES[(brief.charCodeAt(0) + +brief.slice(1) + 'SPED'.indexOf(who)) % 4]);
const missing = missingTools(); if (missing.length) { console.log('missing: ' + missing.join(', ') + '\napt-get install -y xvfb xdotool openbox ffmpeg'); process.exit(1); }
const out = resolve(val('--out', join(tmpdir(), 'usersim', `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${brief}-${persona}`)));
if (existsSync(join(out, 'about.json'))) { console.log('there is a visit in ' + out + ' already'); process.exit(1); }
mkdirSync(join(out, 'sealed'), { recursive: true });
const whole = T.task + '\n\n## Judge\n\n' + T.judge, task = whole.split(/^## Judge/m)[0].trim(), [W, H] = size.split('x');
let commit = ''; try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
writeFileSync(join(out, 'about.json'), JSON.stringify({ brief, persona, size, page: T.page || PAGE, commit, slow: +process.env.USERSIM_SLOW || 1, window: !!process.env.USERSIM_WINDOW, account: T ? T.account || 'none' : 'none', started: new Date().toISOString() }, null, 1));

const system = `${PERSONAS[persona]}

You are at a computer. Its screen is ${W} by ${H} pixels, measured from the top left corner. A browser is open at ${T.page ? 'JEKray, a program in which optical benches are laid out' : 'the Coating designer, a program for designing thin-film optical coatings'}. You see the screen only as pictures, and you act only with the mouse and the keyboard. Every action gives you the screen as it is afterwards.

This visit is also a test of the program, so honesty matters more than success:
- Work as the person above would. A coating may be ordered from what this program says, so what matters most is whether its numbers are right and mean what they seem to mean. Where you can, work out roughly what a number should be before you read it, and note any that surprises you.
- What the program is like to use matters as much as whether it works. Hesitating, hunting for something or guessing at a word is worth a note, however small, if a person like you would have been held up.
${T && T.keys ? '' : '- You work with the mouse, as most people do. Find things on the screen, in the menus, on buttons and by right click. Do not use keyboard shortcuts, even where the program shows them; the keyboard is for typing names and numbers into boxes, and Return to finish.\n'}${T.phone ? '- The screen is a phone’s: a click is a tap, and there is nothing to hover with.\n' : ''}- Stay in the program. You may use the browser's own tabs, Back and reload as anyone would, but not its developer tools, nor its address bar unless the task says so.
- When something goes wrong, surprises you or takes you several tries, call note at that moment, before finding a way round it. A label you misread or a control you could not find counts.
- Aim at the middle of things and check on the screen that each action did what you meant. If a click seems to have missed, zoom in and try once more before you call it a fault; say honestly when it may have been your own slip.
- You care about your work. Whenever the program says or lets you think that something is saved, moved, copied or deleted, check that it is so, by looking for it where it should be. Note any time it was not, or when you could not tell. Say where you believe each thing is kept: this browser, this computer or the cloud.
- Never report a number you did not read on the screen.
- Your pictures of the screen are stills. The line that begins "Watching the screen" says how quickly it answered you, as your eye would have seen it. Where a person like you would have been kept waiting, or would have wondered whether it had worked, note it (kind: slow).
- ${process.env.USERSIM_WINDOW ? '' : 'This computer has no graphics chip, so a jerky 3D view is not worth a note. '}The documentation pages and the rest of the web site are not in this copy.${T && T.account ? ' You are signed in' + ({ free: ' with a free account' }[T.account] ?? ' with a JEKrayPro account') + '.' : ' You are not signed in; do not try to make an account.'}
- You have about ${T && T.actions || 150} actions. Stop when the task is done, or when you are truly stuck, and call finish either way.`;
const me = T.account ? claim(val('--api'), T.account) : null, token = me ? me.token : '', before = me && await cloudOf(token);
const env = { FAULTS: T.faults ? JSON.stringify(T.faults) : '', WIFI: T.wifi ? '1' : '', PHONE: T.phone ? '1' : '', SECOND: T.second ? (T.second.startsWith('mate') ? me.mate : token) + '|' + T.second.split('|')[1] : '' };
const conf = JSON.stringify({ mcpServers: { screen: { command: process.execPath, args: [join(HERE, 'mcp.mjs')], env: { ...env, OUT: out, SIZE: size, PAGE_PATH: T.page || PAGE, TOKEN: token, KEYS: T && T.keys ? '1' : '', FILES: (T && T.files || []).join('\n'), USERSIM_SITE: process.env.USERSIM_SITE || '', ...Object.fromEntries(['USERSIM_WINDOW', 'USERSIM_SLOW', 'DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR'].filter(k => process.env[k]).map(k => [k, process.env[k]])) } } } });
const cl = ['-p', task, '--system-prompt', system, '--tools', '', '--strict-mcp-config', '--mcp-config', conf, '--allowedTools', 'mcp__screen', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--max-turns', String(2 * (T && T.actions || 150))];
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
const all = lines('notes.jsonl'), ticks = all.filter(n => n.tick), notes = all.filter(n => !n.tick), page = lines('page.jsonl').filter(x => !/^(film starts|end|refused)$/.test(x.kind) && !/:8787\//.test(x.url || '') && !/GL Driver Message/.test(x.text || '')), acts = lines('actions.jsonl'), acct = existsSync(join(out, 'account.json')) ? JSON.parse(readFileSync(join(out, 'account.json'), 'utf8')) : null;
const dl = join(out, 'sealed', 'home', 'Downloads'), down = existsSync(dl) ? readdirSync(dl) : [];
const after = me && await cloudOf(token), cloud = me ? cloudDiff(before, after) : []; if (me) writeFileSync(join(out, 'sealed', 'cloud.json'), JSON.stringify({ before, after }, null, 1));
const asked = lines('api.jsonl'), bad = asked.filter(x => typeof x.status !== 'number' || x.status >= 400);
const md = [`# ${brief}, ${persona}, ${size}, at ${commit}`, '', `${acts.length} actions, ${notes.length} notes. Built: ${acct ? acct.done : 'the visit did not finish'}.${end && end.is_error ? ' The user stopped: ' + (end.result || end.subtype) : ''}`, '', '## The result it read', '', acct ? acct.result : '-', '', '## What to judge it by', '', (whole.split(/^## Judge/m)[1] || '-').trim(), '', '## Its account', '', acct ? acct.account : '-', '', ...(acct ? ['Scores, 1 to 7: start ' + acct.score_start + ', find ' + acct.score_find + ', clear ' + acct.score_clear + ', trust ' + acct.score_trust + ', again ' + acct.score_again + '. ' + acct.why, '', 'Would change: ' + acct.change, '', 'Would keep: ' + acct.keep] : []), '',
  ...(ticks.length ? ['## Options it went through', '', ...ticks.map(t => `- **${t.option}**, ${t.verdict}. Expected: ${t.expected} Did: ${t.happened}`), ''] : []), '## Its notes (not yet confirmed)', '',
  ...notes.flatMap((n, i) => [`${i + 1}. **${n.kind}** (${n.sure}), screen ${String(n.screen).padStart(3, '0')}. Tried: ${n.tried} Expected: ${n.expected} Saw: ${n.happened}`]), '', '## What the page said of itself (the user never saw this)', '', ...(page.length ? page.map(x => `- step ${x.step}, ${x.t} s, ${x.kind}: ${String(x.text ?? (x.ms ? x.ms + ' ms' : '')).split('\n')[0].slice(0, 300)}`) : ['- nothing']), '', '## Where the screen was slow to answer (over 0.5 s, or stood still for over 0.5 s)', '', ...lines('lag.jsonl').filter(l => l.first > 0.5 || l.still > 0.5).map(l => `- step ${l.step}, ${l.name}: first change ${l.first} s, longest still ${l.still} s, last change ${l.last} s`), '', '## What the cloud holds, against before (the API’s own answer, the user never saw this)', '', ...(cloud.length ? cloud.slice(0, 80) : ['- no change']), ...(cloud.length > 80 ? ['- and ' + (cloud.length - 80) + ' more (sealed/cloud.json)'] : []), '', `## Requests refused or lost (of ${asked.length}; sealed/api.jsonl)`, '', ...(bad.length ? bad.slice(0, 40).map(x => `- ${x.what}: ${x.status}${x.fault ? ' (put there by the test: ' + x.fault + ')' : ''}`) : ['- none']), '', '## Files it brought down', '', ...(down.length ? down.map(f => '- ' + f) : ['- none'])].join('\n') + '\n';
writeFileSync(join(out, 'report.md'), md);
console.log(args.includes('--quiet') ? `${brief} ${persona}: ${acct ? acct.done : 'did not finish' + (end ? ', ' + String(end.result || end.subtype).slice(0, 160) : '')}, ${acts.length} actions, ${notes.length} notes, ${page.filter(x => /exception|crash/.test(x.kind)).length} page errors, ${end ? Math.round(end.duration_ms / 60000) : '?'} min` : md);
process.exit(acct ? 0 : 1);
