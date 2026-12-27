#!/usr/bin/env node
/* Simulated visitors to the web site: each a Claude with a screen, a pointer and typing, and nothing else.
     bundle exec jekyll build --config _config.yml,_config.cloudflare.yml -d <built>
     node .github/site-visits/visit.mjs --site <built> --out <folder> [--at 4] [F1 E3 …]        (none named: all; those made already are skipped) */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VISITS } from './visits.mjs';
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const SITE = resolve(val('--site')), OUTS = resolve(val('--out')), AT = +val('--at', 4), HERE = dirname(fileURLToPath(import.meta.url)), names = args.length ? args : Object.keys(VISITS);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.mp4': 'video/mp4' };
const isFile = p => existsSync(p) && statSync(p).isFile();
/* as Cloudflare serves it: a page with or without its .html, a folder's index, 404.html for the rest */
const server = createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), p = join(SITE, decodeURIComponent(u.pathname)); let f = [p, p + '.html'].find(isFile);
  if (!f && isFile(join(p, 'index.html'))) { if (!u.pathname.endsWith('/')) { r.writeHead(308, { Location: u.pathname + '/' + u.search }); return r.end(); } f = join(p, 'index.html'); }
  const g = f || join(SITE, '404.html'); r.writeHead(f ? 200 : 404, { 'Content-Type': MIME[extname(g)] || 'application/octet-stream' }); r.end(readFileSync(g));
});
await new Promise(r => server.listen(0, '127.0.0.1', r)); const BASE = 'http://localhost:' + server.address().port;
const system = (v, W, H) => `${v.who}

You are ${v.phone ? 'on your phone' : 'at a computer'}, looking at a web site you have never seen. The screen is ${W} by ${H}, measured from the top left. You see it only as pictures and act only by ${v.phone ? 'tapping, scrolling and typing' : 'clicking, scrolling and typing'}.
- Behave as this person would: skim, and leave out what does not interest you. Do not read every page to the end out of duty.
- Say only what you read on the screen. What you happen to know about companies or optics is not an answer.
- Be honest rather than kind: a hesitation, a guess or a word you did not know is what we want to hear about.
- Nothing is really sent or bought; do not try to sign in.
- ${v.kind === 'first' ? 'Look at this one page only, for as long as you naturally would (scroll if you would). Do not follow links. Then call finish.' : 'You have about 30 actions. When you have it, or would have given up, call finish.'}`;
async function visit(name) {
  const v = VISITS[name], out = join(OUTS, name); if (existsSync(join(out, 'answers.json'))) return console.log(name, 'made already');
  mkdirSync(out, { recursive: true }); const [W, H] = v.phone ? [390, 844] : [1366, 768];
  const conf = JSON.stringify({ mcpServers: { screen: { command: process.execPath, args: [join(HERE, 'screen.mjs')], env: { OUT: out, START: v.at, BASE, PHONE: v.phone ? '1' : '', KIND: v.kind || 'errand' } } } });
  const cl = ['-p', v.task || 'Have a look at this page, then say what you made of it.', '--system-prompt', system(v, W, H), '--tools', '', '--strict-mcp-config', '--mcp-config', conf, '--allowedTools', 'mcp__screen', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--max-turns', '80'];
  const p = spawn('claude', cl, { cwd: mkdtempSync(join(tmpdir(), 'visit-')), stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, MCP_TIMEOUT: '60000' } }), log = createWriteStream(join(out, 'transcript.jsonl'));
  let end = null, buf = ''; p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const m = JSON.parse(l); if (m.type === 'result') end = m; log.write(JSON.stringify(m, (k, x) => (k === 'data' && String(x).length > 5000 ? '(picture)' : x)) + '\n'); } catch { /* not a message */ } } });
  await new Promise(r => p.on('close', r)); log.end();
  const ok = existsSync(join(out, 'answers.json')); console.log(name, ok ? 'done' : 'did not finish: ' + String(end && (end.result || end.subtype)).slice(0, 200));
}
const queue = [...names]; await Promise.all(Array.from({ length: AT }, async () => { while (queue.length) await visit(queue.shift()); })); server.close();
