#!/usr/bin/env node
/* Run the tests that cover a change, or all of them.
     node test/run.mjs                      the tests for what has changed since the last commit (the working tree)
     node test/run.mjs --changed main       … since a branch, tag or commit
     node test/run.mjs --areas bench,field  the tests for these areas (test/areas.mjs lists them)
     node test/run.mjs --full               everything
     node test/run.mjs --list               what each area covers, and what would run for the change
     --no-browser  Node tests only      --no-node  browser groups only      --dry  plan only, run nothing
     --port N  serve the repository on this port
     --serial      the browser groups one after another in one page (as it used to be)    --pages N  on N pages at once
     --live        test the working tree itself, not a copy of it
   --part 2/4    with --full, the second of four shares of the tests (CI runs them on a machine each: test/ci-parts.mjs)
   Every fifth smaller run is made a full one (the count is kept in test/.runs.json); --full resets the count.

   The tests run on a copy of the repository made once the page is built, so the tree can be edited and built again
   while they run. The browser groups are shared out over several pages at once (each its own browser context, so its
   own storage), the longest first by what each took last time (test/.times.json); the groups that measure how
   smoothly the page runs (SOLO) go afterwards on a page of their own, with the machine quiet. */
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, extname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDirect } from './direct.mjs';
import { FW_APPS, checkFolderWindow } from '../../shared/test/folder-window.mjs';
import { AREAS, areasOf, planFor } from './areas.mjs';
import { WEIGHTS, parsePart, shareOf } from './ci-parts.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), repo = resolve(root, '../../..');
const args = process.argv.slice(2), flag = n => args.includes(n), val = n => { const i = args.indexOf(n); return i >= 0 && !args[i + 1]?.startsWith('--') ? args[i + 1] : null; };
// (a flag it does not know, --help say, is not a run of everything: it says so and what there is)
const KNOWN = ['--changed', '--areas', '--full', '--list', '--run', '--no-browser', '--no-node', '--dry', '--port', '--serial', '--pages', '--live', '--console', '--part'];
{ const odd = args.filter(a => a.startsWith('-') && !KNOWN.includes(a)); if (odd.length) { console.log('unknown: ' + odd.join(' ') + '\nflags: ' + KNOWN.join(' ') + ' (the head of test/run.mjs says what each does)'); process.exit(2); } }
const FULL_EVERY = 5, runsFile = join(here, '.runs.json'), timesFile = join(here, '.times.json');
// The automatic sweep samples animation frames over a fixed interval. Run it without a competing test page.
const SOLO = ['Smoothness', 'Sweeps in layers'];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.stl': 'application/octet-stream', '.zmx': 'text/plain', '.jekray': 'application/json', '.txt': 'text/plain', '.woff2': 'font/woff2' };
const nodeFiles = readdirSync(join(here, 'node')).filter(f => f.endsWith('.test.mjs')).sort();

// what changed: the working tree against a commit (default HEAD), as paths relative to this folder
function changedFiles(ref) {
  const out = execFileSync('git', ['diff', '--name-only', ref || 'HEAD', '--'], { cwd: repo, encoding: 'utf8' }) + execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' });
  return [...new Set(out.split('\n').filter(Boolean))].map(f => relative(root, join(repo, f)).replace(/\\/g, '/'));
}
const runs = existsSync(runsFile) ? JSON.parse(readFileSync(runsFile, 'utf8')) : { smaller: 0 };

let areas, why, extraNode = [];
if (flag('--full')) { areas = null; why = 'asked for everything'; }
else if (val('--areas')) { areas = val('--areas').split(',').map(s => s.trim()).filter(Boolean); why = 'the areas asked for'; }
else {
  const ref = val('--changed'), files = changedFiles(ref), A = areasOf(files);
  areas = A.areas; extraNode = A.node;
  why = files.length ? (areas ? 'the change touches ' + files.length + ' file(s) in: ' + (areas.join(', ') || 'test files only') : A.unclaimed ? 'no area claims ' + A.unclaimed : 'the change touches a shared file') : 'nothing has changed';
  if (!files.length) areas = [];
  if (flag('--list')) { console.log('changed:', files.join(', ') || '(nothing)'); }
}
if (flag('--list')) {
  for (const [k, a] of Object.entries(AREAS)) console.log(`${k.padEnd(12)} ${a.what}\n${''.padEnd(13)}node: ${a.node.join(', ') || '-'}\n${''.padEnd(13)}browser: ${a.browser.join(' | ') || '-'}`);
}
let plan = planFor(areas, nodeFiles, extraNode);
if (!plan.full && runs.smaller >= FULL_EVERY - 1) { plan = planFor(null, nodeFiles); why += `; this is the ${FULL_EVERY}th smaller run in a row, so everything runs`; }
const part = parsePart(flag('--part') ? val('--part') || '' : null);
if (part && !plan.full) { console.log('--part goes with --full'); process.exit(1); }
if (part) plan.node = shareOf(plan.node, WEIGHTS.node, part);
console.log(`plan: ${plan.full ? 'everything' : plan.node.length + ' Node test file(s), ' + plan.browser.length + ' browser group(s)'} (${why})`);
if (!plan.full) { console.log('  node:    ' + plan.node.join(', ')); console.log('  browser: ' + (plan.browser.join(' | ') || '-')); }
if (flag('--dry') || (flag('--list') && !flag('--run'))) process.exit(0);
if (!plan.node.length && !(plan.browser && plan.browser.length) && !plan.full) { console.log('nothing to run'); process.exit(0); }

// the page the browser suite loads is the built one: build first
let failed = false;
const t0 = Date.now();
try { execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'inherit' }); } catch { failed = true; console.log('the build failed'); }

// a copy of the repository as it stands now (less its history, installed packages and the vendored libraries, which
// are linked): what the tests read, so the tree is free to change under them
let base = repo, snap = null;
if (!failed && !flag('--live') && !process.env.UPDATE_SNAPSHOT) {
  try {
    snap = mkdtempSync(join(tmpdir(), 'jekray-test-'));
    const skip = new Set(['.git', 'node_modules', '_site', '.jekyll-cache']), vendor = join(repo, 'jek', 'assets', 'vendor');
    cpSync(repo, snap, { recursive: true, filter: src => !skip.has(src.slice(src.lastIndexOf('/') + 1).slice(src.lastIndexOf('\\') + 1)) && src !== vendor });
    if (existsSync(vendor)) symlinkSync(vendor, join(snap, 'jek', 'assets', 'vendor'), 'dir');
    base = snap;
  } catch (err) { console.log('could not copy the repository (' + err.message + '): testing the tree itself'); if (snap) rmSync(snap, { recursive: true, force: true }); snap = null; base = repo; }
}
const rootT = join(base, relative(repo, root));

// Node tests
if (!failed && plan.node.length && !flag('--no-node')) {
  console.log(`\n== Node: ${plan.node.length} file(s)`);
  const r = spawn(process.execPath, ['--test', ...plan.node.map(f => join('test', 'node', f))], { cwd: rootT, stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; r.stdout.on('data', d => { out += d; });
  await new Promise(res => r.on('close', code => { const m = /# pass (\d+)\s+# fail (\d+)/.exec(out); console.log(m ? `Node: ${m[1]} passed, ${m[2]} failed` : out.slice(-400)); if (code) { failed = true; console.log(out.split('\n').filter(l => /^\s*(not ok|error: )/.test(l)).join('\n')); } res(); }));
}

// the browser suite: the chosen groups, on the repository served locally
if (!failed && !flag('--no-browser') && (plan.full || plan.browser.length)) {
  const pw = await loadPlaywright();
  if (!pw) { console.log('Playwright is not installed where Node can find it (npm i -g playwright, or npm i playwright here): the browser suite was not run'); failed = true; }
  else {
    const { server, port } = await serve(+val('--port') || 8765);
    const page = `http://localhost:${port}/jek/tools/jekray-tests.html`;
    // (WebGPU, on the software renderer Chromium carries: the 2D field's graphics-card path is checked on it)
    const b = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu'] });
    if (part ? part.i === 1 : plan.full || plan.node.includes('cloud-save.test.mjs')) {
      let held = 0;
      await checkFolderWindow(b, 'http://localhost:' + port, { ...FW_APPS.jekray, ok: (what, is, why) => { if (is) held++; else { failed = true; console.log('  FAIL ' + what + ' [' + why + ']'); } } }); console.log('the folder window: ' + held + ' checks held');
    }
    if (plan.full && (!part || part.i === 1)) {
      try { await checkDirect(b, 'http://localhost:' + port); }
      catch (error) { console.error('Direct workflow failed', error); failed = true; }
    }
    const errs = [], bad = [], times = {}; let pass = 0, fail = 0;
    // one page working through some groups (null: all of them), in a context of its own
    const runPage = async (groups, br = b) => {
      const ctx = await br.newContext({ viewport: { width: 1400, height: 900 } }), p = await ctx.newPage();
      p.on('pageerror', e => errs.push(e.message.slice(0, 200) + String(e.stack || '').split('\n').filter(l => /^\s+at /.test(l)).slice(0, 8).map(l => '\n      ' + l.trim().replace(/https?:\/\/[^/]+/, '').slice(0, 160)).join('')));
      // what the tests log, to see why one failed: all of it with --console, else the last lines of a page whose checks failed
      const said = [], warned = [];     // (warned: what a check says of its own failure, kept however long ago it was)
      p.on('console', m => { const t = '  console: ' + m.text().slice(0, 1500); if (flag('--console')) console.log(t); else { if (said.includes(t)) said.splice(said.indexOf(t), 1); said.push(t); if (said.length > 40) said.shift(); if (m.type() === 'warning' && !/GPU|GL Driver|swiftshader/i.test(t)) warned.push(t); } });
      await p.goto(page + (groups ? '?groups=' + encodeURIComponent(groups.join('|')) : ''));
      try { await p.waitForFunction(() => /passed|failed|did not/.test(document.getElementById('summary').textContent), null, { timeout: 1800000 }); } catch { console.log('the browser suite did not finish in 30 minutes'); failed = true; }
      const sum = await p.textContent('#summary');
      if (!/^all /.test(sum)) { failed = true; console.log('  ' + sum + (groups ? ' (on a page with: ' + groups.join(' | ') + ')' : '')); [...new Set([...warned.slice(-60), ...said.slice(-15)])].forEach(t => console.log(t)); }
      const tt = await p.evaluate(() => window.__tt ? { rows: window.__tt.rows.map(r => r.ok), groups: window.__tt.groups } : null);
      if (tt) { pass += tt.rows.filter(Boolean).length; fail += tt.rows.filter(x => !x).length; Object.assign(times, tt.groups); }
      bad.push(...await p.$$eval('tbody#rows tr.failed', rs => rs.map(r => { const t = r.innerText.replace(/\s+/g, ' '), i = t.indexOf('threw: '); return i >= 0 ? t.slice(0, Math.min(i, 220)) + ' ' + t.slice(i, i + 400) : t.length > 290 ? t.slice(0, 220) + ' … ' + t.slice(-60) : t; })));
      await ctx.close();
    };
    // the groups to run, by name (all of them: asked of the page)
    let names = plan.full ? null : plan.browser;
    const pages = flag('--serial') ? 1 : +val('--pages') || Math.max(1, Math.min(2, availableParallelism() - 1));   // (two: on three, a check that times the page or drags in 3D failed about one run in two)
    if ((pages > 1 || part) && !names) {
      const ctx = await b.newContext(), p = await ctx.newPage();
      await p.goto(page + '?groups=-'); await p.waitForFunction(() => /passed|failed|did not|no /i.test(document.getElementById('summary').textContent) || window.__tt, null, { timeout: 120000 }).catch(() => {});
      names = await p.evaluate(() => (window.__tt && window.__tt.all) || null);
      if (!names) { console.log('the page did not list its groups' + (part ? '' : ': they run on one page')); if (part) failed = true; }
      else if (part) { const all = names.length; names = shareOf(names, WEIGHTS.browser, part); console.log(`part ${part.i} of ${part.n}: ${names.length} of ${all} groups`); }
      await ctx.close();
    }
    console.log(`\n== browser: ${part && names ? names.length + ' group(s)' : plan.full ? 'all groups' : plan.browser.length + ' group(s)'}${pages > 1 && names ? ', on ' + pages + ' pages at once' : ''} at ${page}`);
    if (pages === 1 || !names) await runPage(part ? names : plan.full ? null : plan.browser);
    else {
      const last = existsSync(timesFile) ? JSON.parse(readFileSync(timesFile, 'utf8')) : { ...WEIGHTS.browser }, w = g => last[g] || 5000;
      const solo = names.filter(g => SOLO.includes(g)), rest = names.filter(g => !SOLO.includes(g)).sort((x, y) => w(y) - w(x));
      const shards = Array.from({ length: Math.min(pages, rest.length || 1) }, () => ({ t: 0, g: [] }));
      for (const g of rest) { const sh = shards.reduce((m, x) => x.t < m.t ? x : m); sh.g.push(g); sh.t += w(g); }
      await Promise.all(shards.filter(sh => sh.g.length).map(sh => runPage(sh.g)));
      // (the checks that time the page, in a browser of their own: after a hundred groups in this one, 3D opened with a hold of 1 s
      // where a fresh one holds for 0.2)
      if (solo.length) { const b1 = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu'] }); try { await runPage(solo, b1); } finally { await b1.close(); } }
      try { writeFileSync(timesFile, JSON.stringify(Object.assign(last, Object.fromEntries(Object.entries(times).map(([g, ms]) => [g, Math.round(ms)]))))); } catch { /* not kept: the next run shares them out evenly */ }
    }
    console.log('browser: ' + (fail ? `${fail} of ${pass + fail} checks failed` : `all ${pass} checks passed`));
    if (fail || !pass || errs.length) failed = true;                    // (an error on the page is a fault though no check met it)
    bad.slice(0, 30).forEach(x => console.log('  FAIL ' + x));
    errs.slice(0, 10).forEach(e => console.log('  page error: ' + e));
    // the groups' times, for keeping the areas honest
    if (Object.keys(times).length) console.log('  slowest groups: ' + Object.entries(times).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([g, ms]) => `${g} ${(ms / 1000).toFixed(1)}s`).join(' · '));
    await b.close(); server.close();
  }
}
if (snap) rmSync(snap, { recursive: true, force: true });
runs.smaller = plan.full ? 0 : runs.smaller + 1;
writeFileSync(runsFile, JSON.stringify(runs));
console.log(`\n${failed ? 'FAILED' : 'passed'} in ${((Date.now() - t0) / 1000).toFixed(0)} s` + (plan.full ? '' : ` (smaller run ${runs.smaller} of ${FULL_EVERY}; the next full run is ${FULL_EVERY - runs.smaller} run(s) away)`));
process.exit(failed ? 1 : 0);

async function loadPlaywright() {
  try { return await import('playwright'); } catch {}
  try { const g = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim(); return await import(join(g, 'playwright', 'index.mjs')); } catch {}
  return null;
}
/* the repository as a static site on the port asked for, or the next free one */
function serve(port) {
  return new Promise(res => {
    const server = createServer((req, rs) => {
      const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      let f = join(base, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
      if (!f.startsWith(base) || !existsSync(f)) { rs.writeHead(404); rs.end(); return; }
      rs.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(rs);
    });
    server.on('error', () => serve(port + 1).then(res));
    server.listen(port, () => res({ server, port }));
  });
}
