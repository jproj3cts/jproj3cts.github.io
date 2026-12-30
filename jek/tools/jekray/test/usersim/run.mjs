#!/usr/bin/env node
/* One visit to JEKray by a simulated user (README.md):
     node run.mjs --task C1 --who S [--person 3] [--api <api.mjs's folder>]      a task of the syllabus (tasks.mjs)
     node run.mjs --brief michelson [--persona student]       a brief of briefs/
     both: [--size 1400x900] [--out folder] [--model name]
     node run.mjs --today          the brief, the person and the screen the date picks
   The user is a Claude started in an empty folder, with the screen's tools and nothing else: no files, no shell, no web,
   no CLAUDE.md. It is given the brief down to "## Judge"; what follows is for whoever goes through the visit. */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HERE, PAGE, REPO, missingTools, watchLock, whenUnlocked } from './screen.mjs';
import { TASKS } from './tasks.mjs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2), val = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const PERSONAS = {
  newcomer: 'You are a curious person who builds and fixes things. You remember a little optics from school (lenses focus, mirrors reflect) and none of the jargon. You have never used optics software.',
  physicist: 'You are an experimental physicist who works at an optics bench every day. You know lasers, modulators, piezos, photodiodes, oscilloscopes and lock-in amplifiers by hand, and work out what a signal should be before you trust a reading. You have never used this program.',
  labhead: 'You are a physicist who runs a laser laboratory. You have built many modulation and locking set-ups (AOMs, EOMs, PDH, servos) and are short of time. You expect a program to use the words a laboratory uses, try the obvious thing first, and distrust a number that is not explained. You have never used this program.',
  student: 'You are a physics student. You know the optics from lectures but have never opened this program, and you read what is on the screen before you click.',
  expert: 'You are an experienced optical engineer who has used other optics software. You are in a hurry, expect the usual conventions (dragging, right click, double click, typing a value and pressing Return) and rarely read instructions.',
  ditherer: 'You are a careful but indecisive experimenter. You change your mind: you put parts in and take them out, use undo and redo often, try settings to see what they do and put them back, and check that things really went back to how they were.',
};
const SIZES = ['1400x900', '1920x1080', '1280x720'], briefs = readdirSync(join(HERE, 'briefs')).filter(f => f.endsWith('.md')).map(f => f.slice(0, -3)).sort();
const day = Math.floor(Date.now() / 864e5), today = args.includes('--today');
const T = TASKS[val('--task')], who = val('--who', T && T.who[0]);
const brief = T ? val('--task') : val('--brief', today ? briefs[day % briefs.length] : null), persona = T ? { N: 'newcomer', S: 'student', E: 'expert', D: 'ditherer', P: 'physicist', Q: 'labhead' }[who] : val('--persona', today ? Object.keys(PERSONAS)[Math.floor(day / briefs.length) % 3] : 'student'), size = val('--size', T && T.size ? T.size : T ? SIZES[(brief.charCodeAt(0) + +brief.slice(1) + 'NSEDPQ'.indexOf(who)) % 3] : today ? SIZES[day % 3] : SIZES[0]);
if (!(T || briefs.includes(brief)) || !PERSONAS[persona]) { console.log(`--brief ${briefs.join(' | ')}\n--persona ${Object.keys(PERSONAS).join(' | ')}`); process.exit(1); }
const missing = missingTools(); if (missing.length) { console.log('missing: ' + missing.join(', ') + '\napt-get install -y xvfb xdotool openbox ffmpeg'); process.exit(1); }
const out = resolve(val('--out', join(tmpdir(), 'usersim', `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${brief}-${persona}`)));
if (existsSync(join(out, 'about.json'))) { console.log('there is a visit in ' + out + ' already'); process.exit(1); }
mkdirSync(join(out, 'sealed'), { recursive: true });
const whole = T ? T.task + '\n\n## Judge\n\n' + T.judge : readFileSync(join(HERE, 'briefs', brief + '.md'), 'utf8'), task = whole.split(/^## Judge/m)[0].trim(), [W, H] = size.split('x');
let commit = ''; try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim(); } catch { /* not a checkout */ }
writeFileSync(join(out, 'about.json'), JSON.stringify({ brief, persona, size, page: (T && T.path) || PAGE, commit, slow: +process.env.USERSIM_SLOW || 1, window: !!process.env.USERSIM_WINDOW, account: T ? T.account || 'none' : 'none', started: new Date().toISOString() }, null, 1));

const system = `${PERSONAS[persona]}

You are at a computer. Its screen is ${W} by ${H} pixels, measured from the top left corner. A browser is open at ${T && T.path && /optic/.test(T.path) ? 'the Optics designer of JEKray, an optics simulator' : 'JEKray, an optics simulator'}. You see the screen only as pictures, and you act only with the mouse and the keyboard. Every action gives you the screen as it is afterwards.

This visit is also a test of the program, so honesty matters more than success:
- Work as the person above would.${T ? ' Where the task says to start from an empty bench, clear what is there and place every part yourself; do not open an example instead.' : ' Start from an empty bench and place every part yourself: do not open an example, a tour or a ready-made bench, and do not write a script.'}
- What the program is like to use matters as much as whether it works. Hesitating, hunting for something or guessing at a word is worth a note, however small, if a person like you would have been held up.
${T && T.keys ? '' : '- You work with the mouse, as most people do. Find things on the screen, in the menus, on buttons and by right click. Do not use keyboard shortcuts, even where the program shows them; the keyboard is for typing names and numbers into boxes, and Return to finish.\n'}- Stay in the program. Do not use the browser's developer tools, nor its address bar unless the task says so.
- When something goes wrong, surprises you or takes you several tries, call note at that moment, before finding a way round it. A label you misread or a control you could not find counts.
- Aim at the middle of things and check on the screen that each action did what you meant. If a click seems to have missed, zoom in and try once more before you call it a fault; say honestly when it may have been your own slip.
- Check the program's numbers against your own physics. Work out what you expect before you read the answer, and note any disagreement with both numbers.
- Never report a number you did not read on the screen.
- Your pictures of the screen are stills. The line that begins "Watching the screen" says how quickly it answered you, as your eye would have seen it. Where a person like you would have been kept waiting, or would have wondered whether it had worked, note it (kind: slow).
- ${process.env.USERSIM_WINDOW ? '' : 'This computer has no graphics chip, so a jerky 3D view is not worth a note. '}The documentation pages and the rest of the web site are not in this copy.${T && T.account ? ' You are signed in with ' + (T.account === 'pro' ? 'a JEKrayPro account' : 'a free account') + '.' : ' You are not signed in; do not try to make an account.'}
- You have about ${T && T.actions || 150} actions. Stop when the task is done, or when you are truly stuck, and call finish either way.`;
let token = '';
if (T && T.account) { const ppl = JSON.parse(readFileSync(join(val('--api'), 'people.json'), 'utf8')).filter(p => p.plan === T.account); token = ppl[+val('--person', 0) % ppl.length].token; }
const conf = JSON.stringify({ mcpServers: { screen: { command: process.execPath, args: [join(HERE, 'mcp.mjs')], env: { OUT: out, SIZE: size, PAGE_PATH: (T && T.path) || PAGE, TOKEN: token, KEYS: T && T.keys ? '1' : '', FILES: (T && T.files || []).join('\n'), USERSIM_SITE: process.env.USERSIM_SITE || '', ...Object.fromEntries(['USERSIM_WINDOW', 'USERSIM_SLOW', 'DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR'].filter(k => process.env[k]).map(k => [k, process.env[k]])) } } } });
const cl = ['-p', task, '--system-prompt', system, '--tools', '', '--strict-mcp-config', '--mcp-config', conf, '--allowedTools', 'mcp__screen', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--max-turns', String(2 * (T && T.actions || 150))];
if (val('--model')) cl.push('--model', val('--model'));
console.log(`${brief}, ${persona}, ${size}: ${out}`);
await whenUnlocked(); const locked = watchLock();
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
await new Promise(r => p.on('close', r)); log.end(); if (locked()) console.log(`${brief} ${persona}: the screen was locked meanwhile: this visit is worth nothing`);
const lines = f => { const g = join(out, 'sealed', f); return existsSync(g) ? readFileSync(g, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []; };
const all = lines('notes.jsonl'), ticks = all.filter(n => n.tick), notes = all.filter(n => !n.tick), page = lines('page.jsonl').filter(x => !/^(film starts|end|refused)$/.test(x.kind) && !/:8787\//.test(x.url || '')), acts = lines('actions.jsonl'), acct = existsSync(join(out, 'account.json')) ? JSON.parse(readFileSync(join(out, 'account.json'), 'utf8')) : null;
const dl = join(out, 'sealed', 'home', 'Downloads'), down = existsSync(dl) ? readdirSync(dl) : [];
const md = [`# ${brief}, ${persona}, ${size}, at ${commit}`, '', `${acts.length} actions, ${notes.length} notes. Built: ${acct ? acct.done : 'the visit did not finish'}.${end && end.is_error ? ' The user stopped: ' + (end.result || end.subtype) : ''}`, '', '## The result it read', '', acct ? acct.result : '-', '', '## What to judge it by', '', (whole.split(/^## Judge/m)[1] || '-').trim(), '', '## Its account', '', acct ? acct.account : '-', '', ...(acct ? ['Scores, 1 to 7: start ' + acct.score_start + ', find ' + acct.score_find + ', clear ' + acct.score_clear + ', trust ' + acct.score_trust + ', again ' + acct.score_again + '. ' + acct.why, '', 'Would change: ' + acct.change, '', 'Would keep: ' + acct.keep] : []), '',
  ...(ticks.length ? ['## Options it went through', '', ...ticks.map(t => `- **${t.option}**, ${t.verdict}. Expected: ${t.expected} Did: ${t.happened}`), ''] : []), '## Its notes (not yet confirmed)', '',
  ...notes.flatMap((n, i) => [`${i + 1}. **${n.kind}** (${n.sure}), screen ${String(n.screen).padStart(3, '0')}. Tried: ${n.tried} Expected: ${n.expected} Saw: ${n.happened}`]), '', '## What the page said of itself (the user never saw this)', '', ...(page.length ? page.map(x => `- step ${x.step}, ${x.t} s, ${x.kind}: ${String(x.text ?? (x.ms ? x.ms + ' ms' : '')).split('\n')[0].slice(0, 300)}`) : ['- nothing']), '', '## Where the screen was slow to answer (over 0.5 s, or stood still for over 0.5 s)', '', ...lines('lag.jsonl').filter(l => l.first > 0.5 || l.still > 0.5).map(l => `- step ${l.step}, ${l.name}: first change ${l.first} s, longest still ${l.still} s, last change ${l.last} s`), '', '## Files it brought down', '', ...(down.length ? down.map(f => '- ' + f) : ['- none'])].join('\n') + '\n';
writeFileSync(join(out, 'report.md'), md);
console.log(args.includes('--quiet') ? `${brief} ${persona}: ${acct ? acct.done : 'did not finish' + (end ? ', ' + String(end.result || end.subtype).slice(0, 160) : '')}, ${acts.length} actions, ${notes.length} notes, ${page.filter(x => /exception|crash/.test(x.kind)).length} page errors, ${end ? Math.round(end.duration_ms / 60000) : '?'} min` : md);
process.exit(acct ? 0 : 1);
